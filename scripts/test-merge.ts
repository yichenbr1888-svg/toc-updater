import * as fs from "fs";
import * as path from "path";
import { TFile, TFolder } from "obsidian";
import { computeMocUpdate } from "../src/merge";
import { parseMoc, serializeMoc } from "../src/moc";
import { computeReadmeUpdate } from "../src/readme";
import { DEFAULT_SETTINGS } from "../src/settings";

const vaultArgument = process.argv[2];
if (!vaultArgument) {
	console.error("Usage: run the merge test with a fixture vault directory.");
	process.exit(1);
}
const VAULT = path.resolve(vaultArgument);
const settings = { ...DEFAULT_SETTINGS };

const allFiles: TFile[] = [];
const byPath = new Map<string, TFile | TFolder>();
const root = new TFolder("");
const fmOverrides = new Map<string, string>();

function buildFolder(rel: string, parent: TFolder | null): TFolder {
	const folder = rel === "" ? root : new TFolder(rel);
	folder.parent = parent;
	byPath.set(rel, folder);
	for (const entry of fs.readdirSync(path.join(VAULT, rel), { withFileTypes: true })) {
		if (entry.name.startsWith(".")) continue;
		const childRel = rel ? rel + "/" + entry.name : entry.name;
		if (entry.isDirectory()) {
			folder.children.push(buildFolder(childRel, folder));
		} else {
			const file = new TFile(childRel);
			file.parent = folder;
			folder.children.push(file);
			allFiles.push(file);
			byPath.set(childRel, file);
		}
	}
	return folder;
}
buildFolder("", null);

function resolve(linkpath: string): TFile | null {
	const direct = byPath.get(linkpath) ?? byPath.get(linkpath + ".md");
	if (direct instanceof TFile) return direct;
	for (const file of allFiles) {
		if (file.basename === linkpath || file.name === linkpath) return file;
	}
	return null;
}

function frontmatterOf(file: TFile): Record<string, unknown> {
	const override = fmOverrides.get(file.path);
	if (override !== undefined) return { description: override };
	const abs = path.join(VAULT, file.path);
	if (!fs.existsSync(abs)) return {};
	const text = fs.readFileSync(abs, "utf8");
	const match = /^---\n([\s\S]*?)\n---/.exec(text);
	const fm: Record<string, unknown> = {};
	if (match && match[1]) {
		for (const line of match[1].split("\n")) {
			const kv = /^([\w-]+)\s*:\s*(.*)$/.exec(line);
			if (kv && kv[1] && kv[2] !== undefined) fm[kv[1]] = kv[2];
		}
	}
	return fm;
}

const app = {
	vault: {
		cachedRead: async (file: TFile) => fs.readFileSync(path.join(VAULT, file.path), "utf8"),
		getMarkdownFiles: () => allFiles.filter((f) => f.extension === "md"),
		getFiles: () => allFiles,
		getRoot: () => root,
		getAbstractFileByPath: (p: string) => byPath.get(p) ?? null,
	},
	metadataCache: {
		getFirstLinkpathDest: (linkpath: string) => resolve(linkpath),
		getFileCache: (file: TFile) => ({ frontmatter: frontmatterOf(file) }),
	},
};

let failures = 0;
function check(name: string, ok: boolean, detail?: string): void {
	if (ok) {
		console.log(`PASS  ${name}`);
	} else {
		failures++;
		console.log(`FAIL  ${name}${detail ? "\n      " + detail : ""}`);
	}
}

function addMockFile(rel: string): TFile {
	const parts = rel.split("/");
	let parent = root;
	let cur = "";
	for (let i = 0; i < parts.length - 1; i++) {
		cur = cur ? cur + "/" + parts[i] : parts[i];
		let folder = byPath.get(cur);
		if (!(folder instanceof TFolder)) {
			folder = new TFolder(cur);
			folder.parent = parent;
			parent.children.push(folder);
			byPath.set(cur, folder);
		}
		parent = folder;
	}
	const file = new TFile(rel);
	file.parent = parent;
	parent.children.push(file);
	allFiles.push(file);
	byPath.set(rel, file);
	return file;
}

function removeMockFile(rel: string): void {
	const idx = allFiles.findIndex((f) => f.path === rel);
	if (idx >= 0) allFiles.splice(idx, 1);
	byPath.delete(rel);
	const parentRel = rel.includes("/") ? rel.slice(0, rel.lastIndexOf("/")) : "";
	const parent = byPath.get(parentRel);
	if (parent instanceof TFolder) {
		parent.children = parent.children.filter((c) => c.path !== rel);
	}
}

async function main(): Promise<void> {
	const mocPaths = [
		"01-常用资料/常用资料目录.md",
		"02-Java/Java学习目录.md",
		"03-AI/AI目录.md",
		"04-工作文档/工作文档目录.md",
		"06-blog/blog目录.md",
		"07-daily/daily目录.md",
	];

	console.log("== 1. 解析/序列化往返无损 ==");
	for (const rel of mocPaths) {
		const content = fs.readFileSync(path.join(VAULT, rel), "utf8");
		check(`roundtrip ${rel}`, serializeMoc(parseMoc(content)) === content);
	}

	console.log("\n== 2. 基线差异（真实 vault，应只有真实增删） ==");
	for (const rel of mocPaths) {
		const moc = byPath.get(rel);
		if (!(moc instanceof TFile)) continue;
		const update = await computeMocUpdate(app as never, moc, settings);
		if (!update) {
			console.log(`  ${rel}: 无变化`);
			continue;
		}
		console.log(`  ${rel}:`);
		for (const a of update.added) console.log(`    + [${a.section}] ${a.text}`);
		for (const r of update.removed) console.log(`    - [${r.section}] ${r.text}`);
		for (const s of update.newSections) console.log(`    * 新分组 ${s}`);
	}
	const readmeUpdate = await computeReadmeUpdate(app as never, settings);
	console.log(`  README.md: ${readmeUpdate ? "有变化（见下）" : "无变化"}`);
	if (readmeUpdate) {
		for (const a of readmeUpdate.added) console.log(`    + ${a.text}`);
		for (const r of readmeUpdate.removed) console.log(`    - ${r.text}`);
	}
	const wrongRemovals = (readmeUpdate?.removed ?? []).filter(
		(r) => r.text.includes("00-模板") || r.text.includes("Excalidraw")
	);
	check("README 保留仍存在的被忽略文件夹行", wrongRemovals.length === 0);

	console.log("\n== 3. 模拟新增/删除 ==");
	const javaMoc = byPath.get("02-Java/Java学习目录.md");
	const dailyMoc = byPath.get("07-daily/daily目录.md");
	const aiMoc = byPath.get("03-AI/AI目录.md");
	if (!(javaMoc instanceof TFile) || !(dailyMoc instanceof TFile) || !(aiMoc instanceof TFile)) {
		check("MOC 文件存在", false);
		return;
	}

	fmOverrides.set("02-Java/03-Spring/测试新笔记.md", "Spring 测试描述");
	addMockFile("02-Java/03-Spring/测试新笔记.md");
	addMockFile("02-Java/新资料.pdf");
	addMockFile("07-daily/2027-01-01.md");
	addMockFile("03-AI/新文件夹/随便.md");
	removeMockFile("02-Java/05-注解速查/注解详解文档.md");

	const javaUpdate = await computeMocUpdate(app as never, javaMoc, settings);
	check("Java 有更新", javaUpdate !== null);
	if (javaUpdate) {
		const spring = javaUpdate.added.find((a) => a.text.includes("测试新笔记"));
		check("新笔记归入 03 · Spring", spring?.section === "03 · Spring", JSON.stringify(spring));
		check("新笔记带 frontmatter 描述", spring?.text === "- [[测试新笔记]] — Spring 测试描述", spring?.text);
		const pdf = javaUpdate.added.find((a) => a.text.includes("新资料.pdf"));
		check("新 PDF 归入参考资料分组", pdf?.section.includes("参考资料"), JSON.stringify(pdf));
		const removed = javaUpdate.removed.find((r) => r.text.includes("注解详解文档"));
		check("删除文件的条目被移除", removed !== undefined);
		check("空分组被清理", !javaUpdate.newContent.includes("## 05 · 注解速查"));
		check("手写描述保留", javaUpdate.newContent.includes("- [[类与对象与接口与实例]] — 类、对象、接口、实例的关系"));
		check("PDF 条目保留", javaUpdate.newContent.includes("[[MySQL-基础篇.pdf]]"));
		check("date 已更新", javaUpdate.newContent.includes(`date: ${new Date().getFullYear()}-`));
		const springIdx = javaUpdate.newContent.indexOf("## 03 · Spring");
		const newNoteIdx = javaUpdate.newContent.indexOf("[[测试新笔记]]");
		const nextSectionIdx = javaUpdate.newContent.indexOf("## 04 · 开发工具");
		check("新条目插在分组内", springIdx < newNoteIdx && newNoteIdx < nextSectionIdx);
	}

	const dailyUpdate = await computeMocUpdate(app as never, dailyMoc, settings);
	check("daily 有更新", dailyUpdate !== null);
	if (dailyUpdate) {
		check("新建 2027 年 1 月分组", dailyUpdate.newSections.includes("🗓 工作日志 · 2027 年 1 月"));
		const decIdx = dailyUpdate.newContent.indexOf("2026 年 12 月");
		const janIdx = dailyUpdate.newContent.indexOf("2027 年 1 月");
		const relatedIdx = dailyUpdate.newContent.indexOf("## 🔗 相关目录");
		check("月份分组按时间插入", decIdx >= 0 && decIdx < janIdx && janIdx < relatedIdx, `${decIdx},${janIdx},${relatedIdx}`);
		check("相关目录分组保留", dailyUpdate.newContent.includes("[[常用资料目录]]"));
	}

	const aiUpdate = await computeMocUpdate(app as never, aiMoc, settings);
	check("AI 有更新", aiUpdate !== null);
	if (aiUpdate) {
		const fallback = aiUpdate.added.find((a) => a.text.includes("随便"));
		check("未知子文件夹归入待整理", fallback?.section === "📥 待整理", JSON.stringify(fallback));
		check("画板条目保留", aiUpdate.newContent.includes("整理.canvas"));
		check("附件中的 PDF 条目保留", aiUpdate.newContent.includes("【配套资料】大模型面试题200问.pdf"));
	}

	console.log(failures === 0 ? "\n全部通过" : `\n${failures} 项失败`);
	process.exit(failures === 0 ? 0 : 1);
}

void main();