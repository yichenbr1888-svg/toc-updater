import { App, TFile, TFolder } from "obsidian";
import type { ChangeItem, FileUpdate } from "./merge";
import { findMocInFolder } from "./moc";
import { ignoredFolderSet, type TocUpdaterSettings } from "./settings";

const ROW_RE = /^\|\s*`([^`]+)\/`\s*\|/;

export async function computeReadmeUpdate(
	app: App,
	settings: TocUpdaterSettings
): Promise<FileUpdate | null> {
	const readme = app.vault.getAbstractFileByPath("README.md");
	if (!(readme instanceof TFile)) return null;
	const content = await app.vault.cachedRead(readme);
	const lines = content.split("\n");

	const rowIndex = new Map<string, number>();
	lines.forEach((line, index) => {
		const match = ROW_RE.exec(line);
		const name = match?.[1];
		if (name !== undefined) rowIndex.set(name, index);
	});
	if (rowIndex.size === 0) return null;

	const ignored = ignoredFolderSet(settings);
	const folders = app.vault
		.getRoot()
		.children.filter(
			(child): child is TFolder =>
				child instanceof TFolder &&
				!ignored.has(child.name) &&
				!child.name.startsWith(".")
		);

	const removed: ChangeItem[] = [];
	const removeSet = new Set<number>();
	for (const [name, index] of rowIndex) {
		const abstract = app.vault.getAbstractFileByPath(name);
		if (!(abstract instanceof TFolder)) {
			removed.push({ section: "目录说明", text: lines[index] ?? "" });
			removeSet.add(index);
		}
	}

	let lastRow = -1;
	for (const index of rowIndex.values()) {
		lastRow = Math.max(lastRow, index);
	}

	const added: ChangeItem[] = [];
	const newRows: string[] = [];
	for (const folder of folders) {
		if (rowIndex.has(folder.name)) continue;
		const moc = findMocInFolder(folder, settings.mocSuffix);
		const desc = moc
			? `新增目录（待补充说明） → [[${moc.basename}]]`
			: "新增目录（待补充说明）";
		const row = `| \`${folder.name}/\` | ${desc} |`;
		added.push({ section: "目录说明", text: row });
		newRows.push(row);
	}

	if (added.length === 0 && removed.length === 0) return null;

	const out: string[] = [];
	lines.forEach((line, index) => {
		if (removeSet.has(index)) return;
		out.push(line);
		if (index === lastRow) out.push(...newRows);
	});

	return {
		file: readme,
		added,
		removed,
		newSections: [],
		newContent: out.join("\n"),
	};
}