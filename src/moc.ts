import { TFile, TFolder } from "obsidian";

export interface EntryInfo {
	linkpath: string;
	alias: string | null;
	rest: string;
}

export interface MocSection {
	heading: string;
	body: string[];
}

export interface MocDoc {
	preamble: string[];
	sections: MocSection[];
}

const ENTRY_RE = /^-\s+\[\[([^\]|]+)(?:\|([^\]]*))?\]\](.*)$/;
const HEADING_RE = /^##\s+(.*)$/;

export function parseEntry(line: string): EntryInfo | null {
	const match = ENTRY_RE.exec(line);
	if (!match) return null;
	const linkpath = match[1];
	if (linkpath === undefined) return null;
	return {
		linkpath: linkpath.trim(),
		alias: match[2] ?? null,
		rest: match[3] ?? "",
	};
}

export function parseMoc(content: string): MocDoc {
	const preamble: string[] = [];
	const sections: MocSection[] = [];
	let current: MocSection | null = null;
	for (const line of content.split("\n")) {
		const heading = HEADING_RE.exec(line);
		if (heading) {
			current = { heading: (heading[1] ?? "").trim(), body: [] };
			sections.push(current);
		} else if (current) {
			current.body.push(line);
		} else {
			preamble.push(line);
		}
	}
	return { preamble, sections };
}

export function serializeMoc(doc: MocDoc): string {
	let out = doc.preamble.join("\n");
	for (const section of doc.sections) {
		out += "\n## " + section.heading + "\n" + section.body.join("\n");
	}
	return out;
}

export function isMocFile(file: TFile, suffix: string): boolean {
	return file.extension === "md" && file.basename.endsWith(suffix);
}

export function findMocInFolder(folder: TFolder, suffix: string): TFile | null {
	for (const child of folder.children) {
		if (child instanceof TFile && isMocFile(child, suffix)) {
			return child;
		}
	}
	return null;
}

export function findMocForFile(file: TFile, suffix: string): TFile | null {
	let folder = file.parent;
	while (folder) {
		const moc = findMocInFolder(folder, suffix);
		if (moc) return moc;
		folder = folder.parent;
	}
	return null;
}

export function isInsideFolder(file: TFile, folder: TFolder): boolean {
	return file.path.startsWith(folder.path + "/");
}