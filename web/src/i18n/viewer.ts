// The texts the share viewer needs. The dashboard uses them too (as part of
// t); the rest of its texts stay out of the share viewer's bundle.
import { pick } from "./lang";

const en = {
  loading: "Loading…",
  preview: "Preview",
  source: "Source",
  raw: "Raw",
  download: "Download",
  downloadToOpen: "Download it to open it.",
  deadLink: "This link doesn't work anymore.",
  cantOpen: (status: number) => `The file can't be opened (${status}).`,
  noPreview: "There's no preview for this kind of file.",
  tooLargeToShow: "This file is too large to show here.",
  notTextToShow: "This file isn't UTF-8 text, so it can't be shown here.",
  tableFailed: "The table viewer couldn't read this file.",
};

const zh: typeof en = {
  loading: "加载中…",
  preview: "预览",
  source: "源码",
  raw: "原始文件",
  download: "下载",
  downloadToOpen: "请下载后打开。",
  deadLink: "此链接已失效。",
  cantOpen: (status) => `无法打开文件（${status}）。`,
  noPreview: "此类文件无法预览。",
  tooLargeToShow: "文件太大，无法在此显示。",
  notTextToShow: "文件不是 UTF-8 文本，无法在此显示。",
  tableFailed: "表格查看器无法读取此文件。",
};

const ja: typeof en = {
  loading: "読み込み中…",
  preview: "プレビュー",
  source: "ソース",
  raw: "元ファイル",
  download: "ダウンロード",
  downloadToOpen: "ダウンロードして開いてください。",
  deadLink: "このリンクは無効になりました。",
  cantOpen: (status) => `ファイルを開けません（${status}）。`,
  noPreview: "この種類のファイルはプレビューできません。",
  tooLargeToShow: "ファイルが大きすぎるため、ここでは表示できません。",
  notTextToShow: "UTF-8 テキストではないため、ここでは表示できません。",
  tableFailed: "テーブルビューアーでこのファイルを読み込めませんでした。",
};

export const viewerText = pick({ en, zh, ja });
