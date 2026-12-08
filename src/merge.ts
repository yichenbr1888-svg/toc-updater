import { App, TFile, TFolder } from "obsidian";
import {
	isInsideFolder,
	parseEntry,
	parseMoc,
	serializeMoc,
	type MocSection,
} from "./moc";
import { ignoredFolderSet, type TocUpdaterSettings } from "./settings";

export interface ChangeItem {
	section: string;
	text: string;
}

export interface FileUpdate {
	file: TFile;
	added: ChangeItem[];
	removed: ChangeItem[];
	newSections: string[];
	newContent: string;
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})/;
const MONTH_RE = /(\d{4})\s*年\s*(\d{1,2})\s*月/;
const FALLBACK_SECTION = "📥 待整理";

export function collectFiles(
	folder: TFolder,
	settings: TocUpdaterSettings
): TFile[] {
	const ignored = ignoredFolderSet(settings);
	const out: TFile[] = [];
	const walk = (current: TFolder): void => {
		for (const child of current.children) {
			if (child instanceof TFolder) {
				if (ignored.has(child.name) || child.name.startsWith(".")) continue;
				walk(child);
			} else if (child instanceof TFile) {
				if (child.basename.endsWith(settings.mocSuffix)) continue;
				const isExcalidraw = child.name.endsWith(".excalidraw.md");
				if (child.extension === "md") {
					if (isExcalidraw && !settings.includeCanvas) continue;
					out.push(child);
				} else if (child.extension === "pdf" && settings.includePdf) {
					out.push(child);
				} else if (child.extension === "canvas" && settings.includeCanvas) {
					out.push(child);
				}
			}
		}
	};
	walk(folder);
	return out.sort((a, b) => a.path.localeCompare(b.path));
}

function today(): string {
	const now = new Date();
	const month = `${now.getMonth() + 1}`.padStart(2, "0");
	const day = `${now.getDate()}`.padStart(2, "0");
	return `${now.getFullYear()}-${month}-${day}`;
}

function linkFor(app: App, file: TFile): string {
	if (file.extension === "md") {
		const duplicated = app.vault
			.getMarkdownFiles()
			.some((other) => other !== file && other.basename === file.basename);
		return duplicated ? file.path.slice(0, -3) : file.basename;
	}
	const duplicated = app.vault
		.getFiles()
		.some((other) => other !== file && other.name === file.name);
	return duplicated ? file.path : file.name;
}

function entryLine(app: App, file: TFile): string {
	let line = `- [[${linkFor(app, file)}]]`;
	if (file.extension === "md" && !file.name.endsWith(".excalidraw.md")) {
		const cache = app.metadataCache.getFileCache(file);
		const desc: unknown = cache?.frontmatter?.["description"];
		if (typeof desc === "string" && desc.trim().length > 0) {
			line += ` — ${desc.trim()}`;
		}
	}
	return line;
}

function appendEntry(section: MocSection, line: string): void {
	let lastEntry = -1;
	section.body.forEach((bodyLine, index) => {
		if (parseEntry(bodyLine)) lastEntry = index;
	});
	if (lastEntry >= 0) {
		section.body.splice(lastEntry + 1, 0, line);
	} else {
		const at = section.body[0] === "" ? 1 : 0;
		section.body.splice(at, 0, line);
	}
}

function monthKey(heading: string): number | null {
	const match = MONTH_RE.exec(heading);
	if (!match) return null;
	const year = Number(match[1]);
	const month = Number(match[2]);
	if (!Number.isFinite(year) || !Number.isFinite(month)) return null;
	return year * 12 + month;
}

function insertMonthSection(
	sections: MocSection[],
	heading: string,
	body: string[]
): MocSection {
	const section: MocSection = { heading, body };
	const key = monthKey(heading) ?? 0;
	let insertAt = sections.length;
	let lastMonth = -1;
	sections.forEach((existing, index) => {
		const existingKey = monthKey(existing.heading);
		if (existingKey === null) return;
		lastMonth = index;
		if (existingKey > key && insertAt === sections.length) {
			insertAt = index;
		}
	});
	if (insertAt === sections.length) {
		if (lastMonth >= 0) {
			insertAt = lastMonth + 1;
		} else {
			const related = sections.findIndex((s) =>
				s.heading.includes("相关目录")
			);
			if (related >= 0) insertAt = related;
		}
	}
	sections.splice(insertAt, 0, section);
	return section;
}

export async function computeMocUpdate(
	app: App,
	mocFile: TFile,
	settings: TocUpdaterSettings
): Promise<FileUpdate | null> {
	const folder = mocFile.parent;
	if (!folder) return null;
	const content = await app.vault.cachedRead(mocFile);
	const doc = parseMoc(content);
	const files = collectFiles(folder, settings);

	const existing = new Set<string>();
	const subfolderSection = new Map<string, string>();
	const extSection = new Map<string, string>();
	const removed: ChangeItem[] = [];

	for (const section of doc.sections) {
		const keep: string[] = [];
		for (const line of section.body) {
			const entry = parseEntry(line);
			if (!entry) {
				keep.push(line);
				continue;
			}
			const target = app.metadataCache.getFirstLinkpathDest(
				entry.linkpath,
				mocFile.path
			);
			if (!target) {
				removed.push({ section: section.heading, text: line });
				continue;
			}
			keep.push(line);
			if (!isInsideFolder(target, folder)) continue;
			existing.add(target.path);
			const relative = target.path.slice(folder.path.length + 1);
			const slash = relative.indexOf("/");
			if (slash > 0) {
				const sub = relative.slice(0, slash);
				if (!subfolderSection.has(sub)) {
					subfolderSection.set(sub, section.heading);
				}
			}
			const ext = target.name.endsWith(".excalidraw.md")
				? "excalidraw"
				: target.extension;
			if (ext !== "md" && !extSection.has(ext)) {
				extSection.set(ext, section.heading);
			}
		}
		section.body = keep;
	}

	doc.sections = doc.sections.filter((section) =>
		section.body.some(
			(line) => parseEntry(line) !== null || line.trim().length > 0
		)
	);

	const added: ChangeItem[] = [];
	const newSections: string[] = [];
	const blankFirst =
		doc.sections.filter((s) => s.body[0] === "").length >
		doc.sections.length / 2;

	const findSection = (heading: string): MocSection | undefined =>
		doc.sections.find((s) => s.heading === heading);

	for (const file of files) {
		if (existing.has(file.path)) continue;
		let section: MocSection | undefined;

		const date = DATE_RE.exec(file.basename);
		if (date) {
			const year = Number(date[1]);
			const month = Number(date[2]);
			const key = year * 12 + month;
			section = doc.sections.find((s) => monthKey(s.heading) === key);
			if (!section) {
				const heading = `🗓 工作日志 · ${year} 年 ${month} 月`;
				section = insertMonthSection(
					doc.sections,
					heading,
					blankFirst ? [""] : []
				);
				newSections.push(heading);
			}
		} else {
			const relative = file.path.slice(folder.path.length + 1);
			const slash = relative.indexOf("/");
			const sub = slash > 0 ? relative.slice(0, slash) : null;
			const ext = file.name.endsWith(".excalidraw.md")
				? "excalidraw"
				: file.extension;
			const heading =
				(sub !== null ? subfolderSection.get(sub) : undefined) ??
				extSection.get(ext) ??
				FALLBACK_SECTION;
			section = findSection(heading);
			if (!section) {
				section = { heading, body: blankFirst ? [""] : [] };
				doc.sections.push(section);
				newSections.push(heading);
			}
		}

		const line = entryLine(app, file);
		appendEntry(section, line);
		added.push({ section: section.heading, text: line });
	}

	if (added.length === 0 && removed.length === 0) return null;

	if (doc.preamble[0]?.trim() === "---") {
		for (let i = 1; i < doc.preamble.length; i++) {
			const line = doc.preamble[i];
			if (line === undefined) continue;
			if (line.trim() === "---") break;
			if (/^date\s*:/.test(line)) {
				doc.preamble[i] = `date: ${today()}`;
				break;
			}
		}
	}

	return {
		file: mocFile,
		added,
		removed,
		newSections,
		newContent: serializeMoc(doc),
	};
}