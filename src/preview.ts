import { App, Modal, Setting } from "obsidian";
import type { FileUpdate } from "./merge";

export class UpdatePreviewModal extends Modal {
	private updates: FileUpdate[];
	private onConfirm: () => void;

	constructor(app: App, updates: FileUpdate[], onConfirm: () => void) {
		super(app);
		this.updates = updates;
		this.onConfirm = onConfirm;
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.addClass("toc-preview");
		contentEl.createEl("h2", { text: "目录更新预览" });

		let addedCount = 0;
		let removedCount = 0;
		for (const update of this.updates) {
			addedCount += update.added.length;
			removedCount += update.removed.length;
		}
		contentEl.createEl("p", {
			cls: "toc-preview-summary",
			text: `共 ${this.updates.length} 个文件：新增 ${addedCount} 条，移除 ${removedCount} 条。已有条目的描述与分组保持不变。`,
		});

		const list = contentEl.createDiv({ cls: "toc-preview-list" });
		for (const update of this.updates) {
			const block = list.createDiv({ cls: "toc-preview-file" });
			block.createDiv({
				cls: "toc-preview-filename",
				text: update.file.path,
			});
			for (const heading of update.newSections) {
				block.createDiv({
					cls: "toc-preview-newsection",
					text: `新分组：${heading}`,
				});
			}
			for (const item of update.added) {
				const row = block.createDiv({ cls: "toc-preview-added" });
				row.createSpan({ cls: "toc-preview-sign", text: "+" });
				row.createSpan({
					cls: "toc-preview-text",
					text: `〔${item.section}〕${item.text}`,
				});
			}
			for (const item of update.removed) {
				const row = block.createDiv({ cls: "toc-preview-removed" });
				row.createSpan({ cls: "toc-preview-sign", text: "−" });
				row.createSpan({
					cls: "toc-preview-text",
					text: `〔${item.section}〕${item.text}`,
				});
			}
		}

		new Setting(contentEl)
			.addButton((button) =>
				button
					.setButtonText("确认更新")
					.setCta()
					.onClick(() => {
						this.close();
						this.onConfirm();
					})
			)
			.addButton((button) =>
				button.setButtonText("取消").onClick(() => this.close())
			);
	}

	onClose(): void {
		this.contentEl.empty();
	}
}