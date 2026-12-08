import { App, PluginSettingTab, Setting, SettingDefinitionItem } from "obsidian";
import type TocUpdaterPlugin from "./main";

export interface TocUpdaterSettings {
	mocSuffix: string;
	includePdf: boolean;
	includeCanvas: boolean;
	updateReadme: boolean;
	ignoredFolders: string;
}

export const DEFAULT_SETTINGS: TocUpdaterSettings = {
	mocSuffix: "目录",
	includePdf: true,
	includeCanvas: true,
	updateReadme: true,
	ignoredFolders: "附件, Excalidraw, Hearth, HiLighter, 文件导出, 00-模板",
};

export function ignoredFolderSet(settings: TocUpdaterSettings): Set<string> {
	return new Set(
		settings.ignoredFolders
			.split(/[,，]/)
			.map((name) => name.trim())
			.filter((name) => name.length > 0)
	);
}

export class TocUpdaterSettingTab extends PluginSettingTab {
	plugin: TocUpdaterPlugin;

	constructor(app: App, plugin: TocUpdaterPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		return [
			{
				name: "目录笔记后缀",
				desc: "文件名以此结尾的笔记视为目录（MOC），如「目录」匹配 Java学习目录.md。",
				control: {
					type: "text",
					key: "mocSuffix",
					placeholder: "目录",
				},
			},
			{
				name: "收录 PDF 文件",
				desc: "扫描目录时把 PDF 附件也列入索引。",
				control: {
					type: "toggle",
					key: "includePdf",
				},
			},
			{
				name: "收录画板文件",
				desc: "扫描目录时把 Canvas 与 Excalidraw 画板也列入索引。",
				control: {
					type: "toggle",
					key: "includeCanvas",
				},
			},
			{
				name: "同步 README 总表",
				desc: "「更新全部目录」时同步根目录 README.md 的目录说明表格（增删文件夹行，保留已有描述）。",
				control: {
					type: "toggle",
					key: "updateReadme",
				},
			},
			{
				name: "忽略的文件夹",
				desc: "逗号分隔。扫描与更新时跳过这些文件夹（含任意层级的同名子文件夹）。",
				control: {
					type: "text",
					key: "ignoredFolders",
					placeholder: "附件, Excalidraw, 00-模板",
				},
			},
		];
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		if (key === "mocSuffix" && typeof value === "string" && value.trim()) {
			this.plugin.settings.mocSuffix = value.trim();
		} else if (key === "includePdf") {
			this.plugin.settings.includePdf = value === true;
		} else if (key === "includeCanvas") {
			this.plugin.settings.includeCanvas = value === true;
		} else if (key === "updateReadme") {
			this.plugin.settings.updateReadme = value === true;
		} else if (key === "ignoredFolders" && typeof value === "string") {
			this.plugin.settings.ignoredFolders = value;
		} else {
			return;
		}
		await this.plugin.saveSettings();
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		new Setting(containerEl)
			.setName("目录笔记后缀")
			.setDesc("文件名以此结尾的笔记视为目录（MOC），如「目录」匹配 Java学习目录.md。")
			.addText((text) =>
				text
					.setPlaceholder("目录")
					.setValue(this.plugin.settings.mocSuffix)
					.onChange(async (value) => {
						if (!value.trim()) return;
						this.plugin.settings.mocSuffix = value.trim();
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("收录 PDF 文件")
			.setDesc("扫描目录时把 PDF 附件也列入索引。")
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.includePdf)
					.onChange(async (value) => {
						this.plugin.settings.includePdf = value;
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("收录画板文件")
			.setDesc("扫描目录时把 Canvas 与 Excalidraw 画板也列入索引。")
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.includeCanvas)
					.onChange(async (value) => {
						this.plugin.settings.includeCanvas = value;
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("同步 README 总表")
			.setDesc("「更新全部目录」时同步根目录 README.md 的目录说明表格（增删文件夹行，保留已有描述）。")
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.updateReadme)
					.onChange(async (value) => {
						this.plugin.settings.updateReadme = value;
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("忽略的文件夹")
			.setDesc("逗号分隔。扫描与更新时跳过这些文件夹（含任意层级的同名子文件夹）。")
			.addText((text) =>
				text
					.setPlaceholder("附件, Excalidraw, 00-模板")
					.setValue(this.plugin.settings.ignoredFolders)
					.onChange(async (value) => {
						this.plugin.settings.ignoredFolders = value;
						await this.plugin.saveSettings();
					})
			);
	}
}