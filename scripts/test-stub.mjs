export class TAbstractFile {
	constructor(path) {
		this.path = path;
		this.name = path.split("/").pop() ?? "";
		this.parent = null;
	}
}

export class TFile extends TAbstractFile {
	constructor(path) {
		super(path);
		const dot = this.name.lastIndexOf(".");
		this.extension = dot > 0 ? this.name.slice(dot + 1) : "";
		this.basename =
			this.extension === "md"
				? this.name.slice(0, -3)
				: dot > 0
					? this.name.slice(0, dot)
					: this.name;
	}
}

export class TFolder extends TAbstractFile {
	constructor(path) {
		super(path);
		this.children = [];
	}
}

export class PluginSettingTab {
	constructor() {}
}

export class Setting {
	constructor() {}
	setName() { return this; }
	setDesc() { return this; }
	addText() { return this; }
	addToggle() { return this; }
	addButton() { return this; }
}

export class Notice {
	constructor() {}
}

export class Plugin {
	constructor() {}
}

export class Modal {
	constructor() {}
}