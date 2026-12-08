import { Notice, Plugin } from "obsidian";
import { computeMocUpdate, type FileUpdate } from "./merge";
import { findMocForFile, isMocFile } from "./moc";
import { UpdatePreviewModal } from "./preview";
import { computeReadmeUpdate } from "./readme";
import {
	DEFAULT_SETTINGS,
	TocUpdaterSettingTab,
	ignoredFolderSet,
	type TocUpdaterSettings,
} from "./settings";

export default class TocUpdaterPlugin extends Plugin {
	settings: TocUpdaterSettings;

	async onload() {
		await this.loadSettings();

		this.addSettingTab(new TocUpdaterSettingTab(this.app, this));

		this.addRibbonIcon("folder-sync", "更新当前目录", () => {
			void this.updateCurrent();
		});

		this.addCommand({
			id: "update-current",
			name: "更新当前笔记所在目录",
			callback: () => void this.updateCurrent(),
		});

		this.addCommand({
			id: "update-all",
			name: "更新全部目录",
			callback: () => void this.updateAll(),
		});
	}

	async loadSettings() {
		this.settings = Object.assign(
			{},
			DEFAULT_SETTINGS,
			(await this.loadData()) as Partial<TocUpdaterSettings>
		);
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}

	private async updateCurrent(): Promise<void> {
		const active = this.app.workspace.getActiveFile();
		if (!active) {
			await this.updateAll();
			return;
		}
		const moc = isMocFile(active, this.settings.mocSuffix)
			? active
			: findMocForFile(active, this.settings.mocSuffix);
		if (!moc) {
			new Notice(
				`未找到所在文件夹的目录笔记（*${this.settings.mocSuffix}.md）`
			);
			return;
		}
		const update = await computeMocUpdate(this.app, moc, this.settings);
		if (!update) {
			new Notice(`「${moc.basename}」已是最新，无需更新`);
			return;
		}
		new UpdatePreviewModal(this.app, [update], () => {
			void this.applyUpdates([update]);
		}).open();
	}

	private async updateAll(): Promise<void> {
		const ignored = ignoredFolderSet(this.settings);
		const mocs = this.app.vault.getMarkdownFiles().filter((file) => {
			if (!isMocFile(file, this.settings.mocSuffix)) return false;
			return !file.path
				.split("/")
				.some((part) => ignored.has(part) || part.startsWith("."));
		});
		const updates: FileUpdate[] = [];
		for (const moc of mocs) {
			const update = await computeMocUpdate(this.app, moc, this.settings);
			if (update) updates.push(update);
		}
		if (this.settings.updateReadme) {
			const readme = await computeReadmeUpdate(this.app, this.settings);
			if (readme) updates.push(readme);
		}
		if (updates.length === 0) {
			new Notice("所有目录已是最新，无需更新");
			return;
		}
		new UpdatePreviewModal(this.app, updates, () => {
			void this.applyUpdates(updates);
		}).open();
	}

	private async applyUpdates(updates: FileUpdate[]): Promise<void> {
		let addedCount = 0;
		let removedCount = 0;
		for (const update of updates) {
			await this.app.vault.modify(update.file, update.newContent);
			addedCount += update.added.length;
			removedCount += update.removed.length;
		}
		new Notice(
			`目录更新完成：${updates.length} 个文件，新增 ${addedCount} 条，移除 ${removedCount} 条`
		);
	}
}