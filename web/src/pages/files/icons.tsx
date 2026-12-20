// File and folder icons in the style of VS Code, from the vscode-icons set
// (unplugin-icons turns each ~icons/… import into a component at build
// time, so only the icons named here are bundled). The set draws its icons
// for dark themes; where it has a light version too, each shows in its mode.

import type { ComponentType, SVGProps } from "react";
import { cn } from "@/lib/utils";
import DefaultFile from "~icons/vscode-icons/default-file";
import DefaultFolder from "~icons/vscode-icons/default-folder";
import DefaultFolderOpen from "~icons/vscode-icons/default-folder-opened";
import Agents from "~icons/vscode-icons/file-type-agents";
import Ai from "~icons/vscode-icons/file-type-ai";
import Astro from "~icons/vscode-icons/file-type-astro";
import Audio from "~icons/vscode-icons/file-type-audio";
import Avif from "~icons/vscode-icons/file-type-avif";
import Bat from "~icons/vscode-icons/file-type-bat";
import Binary from "~icons/vscode-icons/file-type-binary";
import Blender from "~icons/vscode-icons/file-type-blender";
import Bun from "~icons/vscode-icons/file-type-bun";
import Bundler from "~icons/vscode-icons/file-type-bundler";
import C from "~icons/vscode-icons/file-type-c";
import Caddy from "~icons/vscode-icons/file-type-caddy";
import Changelog from "~icons/vscode-icons/file-type-changelog";
import Cheader from "~icons/vscode-icons/file-type-cheader";
import Class from "~icons/vscode-icons/file-type-class";
import Claude from "~icons/vscode-icons/file-type-claude";
import Clojure from "~icons/vscode-icons/file-type-clojure";
import Codeowners from "~icons/vscode-icons/file-type-codeowners";
import Config from "~icons/vscode-icons/file-type-config";
import Contributing from "~icons/vscode-icons/file-type-contributing";
import Cpp from "~icons/vscode-icons/file-type-cpp";
import Cppheader from "~icons/vscode-icons/file-type-cppheader";
import Csharp from "~icons/vscode-icons/file-type-csharp";
import Css from "~icons/vscode-icons/file-type-css";
import Csv from "~icons/vscode-icons/file-type-csv";
import Dartlang from "~icons/vscode-icons/file-type-dartlang";
import Diff from "~icons/vscode-icons/file-type-diff";
import Docker from "~icons/vscode-icons/file-type-docker";
import Dotenv from "~icons/vscode-icons/file-type-dotenv";
import Drawio from "~icons/vscode-icons/file-type-drawio";
import Elixir from "~icons/vscode-icons/file-type-elixir";
import Epub from "~icons/vscode-icons/file-type-epub";
import Erlang from "~icons/vscode-icons/file-type-erlang";
import Eslint from "~icons/vscode-icons/file-type-eslint";
import Excalidraw from "~icons/vscode-icons/file-type-excalidraw";
import Excel from "~icons/vscode-icons/file-type-excel";
import Favicon from "~icons/vscode-icons/file-type-favicon";
import Font from "~icons/vscode-icons/file-type-font";
import Git from "~icons/vscode-icons/file-type-git";
import Go from "~icons/vscode-icons/file-type-go";
import GoPackage from "~icons/vscode-icons/file-type-go-package";
import GoWork from "~icons/vscode-icons/file-type-go-work";
import Graphql from "~icons/vscode-icons/file-type-graphql";
import Haskell from "~icons/vscode-icons/file-type-haskell";
import Html from "~icons/vscode-icons/file-type-html";
import Image from "~icons/vscode-icons/file-type-image";
import Ini from "~icons/vscode-icons/file-type-ini";
import Jar from "~icons/vscode-icons/file-type-jar";
import Java from "~icons/vscode-icons/file-type-java";
import Js from "~icons/vscode-icons/file-type-js";
import Jsconfig from "~icons/vscode-icons/file-type-jsconfig";
import Json from "~icons/vscode-icons/file-type-json";
import Json5 from "~icons/vscode-icons/file-type-json5";
import Julia from "~icons/vscode-icons/file-type-julia";
import Jupyter from "~icons/vscode-icons/file-type-jupyter";
import Just from "~icons/vscode-icons/file-type-just";
import Kotlin from "~icons/vscode-icons/file-type-kotlin";
import Less from "~icons/vscode-icons/file-type-less";
import License from "~icons/vscode-icons/file-type-license";
import LightAgents from "~icons/vscode-icons/file-type-light-agents";
import LightAstro from "~icons/vscode-icons/file-type-light-astro";
import LightCodeowners from "~icons/vscode-icons/file-type-light-codeowners";
import LightConfig from "~icons/vscode-icons/file-type-light-config";
import LightFont from "~icons/vscode-icons/file-type-light-font";
import LightIni from "~icons/vscode-icons/file-type-light-ini";
import LightJs from "~icons/vscode-icons/file-type-light-js";
import LightJsconfig from "~icons/vscode-icons/file-type-light-jsconfig";
import LightJson from "~icons/vscode-icons/file-type-light-json";
import LightJson5 from "~icons/vscode-icons/file-type-light-json5";
import LightMdx from "~icons/vscode-icons/file-type-light-mdx";
import LightNim from "~icons/vscode-icons/file-type-light-nim";
import LightPnpm from "~icons/vscode-icons/file-type-light-pnpm";
import LightPrettier from "~icons/vscode-icons/file-type-light-prettier";
import LightReactjs from "~icons/vscode-icons/file-type-light-reactjs";
import LightRust from "~icons/vscode-icons/file-type-light-rust";
import LightTestjs from "~icons/vscode-icons/file-type-light-testjs";
import LightTex from "~icons/vscode-icons/file-type-light-tex";
import LightToml from "~icons/vscode-icons/file-type-light-toml";
import LightVite from "~icons/vscode-icons/file-type-light-vite";
import LightVitest from "~icons/vscode-icons/file-type-light-vitest";
import LightYaml from "~icons/vscode-icons/file-type-light-yaml";
import Log from "~icons/vscode-icons/file-type-log";
import Lua from "~icons/vscode-icons/file-type-lua";
import Markdown from "~icons/vscode-icons/file-type-markdown";
import Mdx from "~icons/vscode-icons/file-type-mdx";
import Nim from "~icons/vscode-icons/file-type-nim";
import Nix from "~icons/vscode-icons/file-type-nix";
import Npm from "~icons/vscode-icons/file-type-npm";
import Objectivec from "~icons/vscode-icons/file-type-objectivec";
import Ocaml from "~icons/vscode-icons/file-type-ocaml";
import Oxlint from "~icons/vscode-icons/file-type-oxlint";
import Pdf2 from "~icons/vscode-icons/file-type-pdf2";
import Perl from "~icons/vscode-icons/file-type-perl";
import Photoshop from "~icons/vscode-icons/file-type-photoshop";
import Php from "~icons/vscode-icons/file-type-php";
import Pip from "~icons/vscode-icons/file-type-pip";
import Pnpm from "~icons/vscode-icons/file-type-pnpm";
import Powerpoint from "~icons/vscode-icons/file-type-powerpoint";
import Powershell from "~icons/vscode-icons/file-type-powershell";
import Prettier from "~icons/vscode-icons/file-type-prettier";
import Procfile from "~icons/vscode-icons/file-type-procfile";
import Protobuf from "~icons/vscode-icons/file-type-protobuf";
import Python from "~icons/vscode-icons/file-type-python";
import R from "~icons/vscode-icons/file-type-r";
import Reactjs from "~icons/vscode-icons/file-type-reactjs";
import Reactts from "~icons/vscode-icons/file-type-reactts";
import Readme from "~icons/vscode-icons/file-type-readme";
import Rest from "~icons/vscode-icons/file-type-rest";
import Robots from "~icons/vscode-icons/file-type-robots";
import Ruby from "~icons/vscode-icons/file-type-ruby";
import Rust from "~icons/vscode-icons/file-type-rust";
import Sass from "~icons/vscode-icons/file-type-sass";
import Scala from "~icons/vscode-icons/file-type-scala";
import Scss from "~icons/vscode-icons/file-type-scss";
import Shell from "~icons/vscode-icons/file-type-shell";
import Sketch from "~icons/vscode-icons/file-type-sketch";
import Sql from "~icons/vscode-icons/file-type-sql";
import Sqlite from "~icons/vscode-icons/file-type-sqlite";
import Svelte from "~icons/vscode-icons/file-type-svelte";
import Svg from "~icons/vscode-icons/file-type-svg";
import Swift from "~icons/vscode-icons/file-type-swift";
import Terraform from "~icons/vscode-icons/file-type-terraform";
import Testjs from "~icons/vscode-icons/file-type-testjs";
import Testts from "~icons/vscode-icons/file-type-testts";
import Tex from "~icons/vscode-icons/file-type-tex";
import Text from "~icons/vscode-icons/file-type-text";
import Toml from "~icons/vscode-icons/file-type-toml";
import Tsconfig from "~icons/vscode-icons/file-type-tsconfig";
import Typescript from "~icons/vscode-icons/file-type-typescript";
import Typescriptdef from "~icons/vscode-icons/file-type-typescriptdef";
import Video from "~icons/vscode-icons/file-type-video";
import Vim from "~icons/vscode-icons/file-type-vim";
import Vite from "~icons/vscode-icons/file-type-vite";
import Vitest from "~icons/vscode-icons/file-type-vitest";
import Vscode from "~icons/vscode-icons/file-type-vscode";
import Vue from "~icons/vscode-icons/file-type-vue";
import Wasm from "~icons/vscode-icons/file-type-wasm";
import Word from "~icons/vscode-icons/file-type-word";
import Xml from "~icons/vscode-icons/file-type-xml";
import Yaml from "~icons/vscode-icons/file-type-yaml";
import Yarn from "~icons/vscode-icons/file-type-yarn";
import Zig from "~icons/vscode-icons/file-type-zig";
import Zip from "~icons/vscode-icons/file-type-zip";
import Zsh from "~icons/vscode-icons/file-type-zsh";
import FolderAndroid from "~icons/vscode-icons/folder-type-android";
import FolderAndroidOpen from "~icons/vscode-icons/folder-type-android-opened";
import FolderApi from "~icons/vscode-icons/folder-type-api";
import FolderApiOpen from "~icons/vscode-icons/folder-type-api-opened";
import FolderApp from "~icons/vscode-icons/folder-type-app";
import FolderAppOpen from "~icons/vscode-icons/folder-type-app-opened";
import FolderAsset from "~icons/vscode-icons/folder-type-asset";
import FolderAssetOpen from "~icons/vscode-icons/folder-type-asset-opened";
import FolderAudio from "~icons/vscode-icons/folder-type-audio";
import FolderAudioOpen from "~icons/vscode-icons/folder-type-audio-opened";
import FolderBinary from "~icons/vscode-icons/folder-type-binary";
import FolderBinaryOpen from "~icons/vscode-icons/folder-type-binary-opened";
import FolderCertificate from "~icons/vscode-icons/folder-type-certificate";
import FolderCertificateOpen from "~icons/vscode-icons/folder-type-certificate-opened";
import FolderClient from "~icons/vscode-icons/folder-type-client";
import FolderClientOpen from "~icons/vscode-icons/folder-type-client-opened";
import FolderComponent from "~icons/vscode-icons/folder-type-component";
import FolderComponentOpen from "~icons/vscode-icons/folder-type-component-opened";
import FolderConfig from "~icons/vscode-icons/folder-type-config";
import FolderConfigOpen from "~icons/vscode-icons/folder-type-config-opened";
import FolderDb from "~icons/vscode-icons/folder-type-db";
import FolderDbOpen from "~icons/vscode-icons/folder-type-db-opened";
import FolderDist from "~icons/vscode-icons/folder-type-dist";
import FolderDistOpen from "~icons/vscode-icons/folder-type-dist-opened";
import FolderDocker from "~icons/vscode-icons/folder-type-docker";
import FolderDockerOpen from "~icons/vscode-icons/folder-type-docker-opened";
import FolderDocs from "~icons/vscode-icons/folder-type-docs";
import FolderDocsOpen from "~icons/vscode-icons/folder-type-docs-opened";
import FolderFonts from "~icons/vscode-icons/folder-type-fonts";
import FolderFontsOpen from "~icons/vscode-icons/folder-type-fonts-opened";
import FolderGit from "~icons/vscode-icons/folder-type-git";
import FolderGitOpen from "~icons/vscode-icons/folder-type-git-opened";
import FolderGithub from "~icons/vscode-icons/folder-type-github";
import FolderGithubOpen from "~icons/vscode-icons/folder-type-github-opened";
import FolderHook from "~icons/vscode-icons/folder-type-hook";
import FolderHookOpen from "~icons/vscode-icons/folder-type-hook-opened";
import FolderIdea from "~icons/vscode-icons/folder-type-idea";
import FolderIdeaOpen from "~icons/vscode-icons/folder-type-idea-opened";
import FolderImages from "~icons/vscode-icons/folder-type-images";
import FolderImagesOpen from "~icons/vscode-icons/folder-type-images-opened";
import FolderInclude from "~icons/vscode-icons/folder-type-include";
import FolderIncludeOpen from "~icons/vscode-icons/folder-type-include-opened";
import FolderIos from "~icons/vscode-icons/folder-type-ios";
import FolderIosOpen from "~icons/vscode-icons/folder-type-ios-opened";
import FolderLibrary from "~icons/vscode-icons/folder-type-library";
import FolderLibraryOpen from "~icons/vscode-icons/folder-type-library-opened";
import FolderLightFonts from "~icons/vscode-icons/folder-type-light-fonts";
import FolderLightFontsOpen from "~icons/vscode-icons/folder-type-light-fonts-opened";
import FolderLightNode from "~icons/vscode-icons/folder-type-light-node";
import FolderLightNodeOpen from "~icons/vscode-icons/folder-type-light-node-opened";
import FolderLinux from "~icons/vscode-icons/folder-type-linux";
import FolderLinuxOpen from "~icons/vscode-icons/folder-type-linux-opened";
import FolderLocale from "~icons/vscode-icons/folder-type-locale";
import FolderLocaleOpen from "~icons/vscode-icons/folder-type-locale-opened";
import FolderLog from "~icons/vscode-icons/folder-type-log";
import FolderLogOpen from "~icons/vscode-icons/folder-type-log-opened";
import FolderMacos from "~icons/vscode-icons/folder-type-macos";
import FolderMacosOpen from "~icons/vscode-icons/folder-type-macos-opened";
import FolderMiddleware from "~icons/vscode-icons/folder-type-middleware";
import FolderMiddlewareOpen from "~icons/vscode-icons/folder-type-middleware-opened";
import FolderMock from "~icons/vscode-icons/folder-type-mock";
import FolderMockOpen from "~icons/vscode-icons/folder-type-mock-opened";
import FolderModel from "~icons/vscode-icons/folder-type-model";
import FolderModelOpen from "~icons/vscode-icons/folder-type-model-opened";
import FolderNode from "~icons/vscode-icons/folder-type-node";
import FolderNodeOpen from "~icons/vscode-icons/folder-type-node-opened";
import FolderNotebooks from "~icons/vscode-icons/folder-type-notebooks";
import FolderNotebooksOpen from "~icons/vscode-icons/folder-type-notebooks-opened";
import FolderPackage from "~icons/vscode-icons/folder-type-package";
import FolderPackageOpen from "~icons/vscode-icons/folder-type-package-opened";
import FolderPlugin from "~icons/vscode-icons/folder-type-plugin";
import FolderPluginOpen from "~icons/vscode-icons/folder-type-plugin-opened";
import FolderPrivate from "~icons/vscode-icons/folder-type-private";
import FolderPrivateOpen from "~icons/vscode-icons/folder-type-private-opened";
import FolderPublic from "~icons/vscode-icons/folder-type-public";
import FolderPublicOpen from "~icons/vscode-icons/folder-type-public-opened";
import FolderPython from "~icons/vscode-icons/folder-type-python";
import FolderPythonOpen from "~icons/vscode-icons/folder-type-python-opened";
import FolderRoute from "~icons/vscode-icons/folder-type-route";
import FolderRouteOpen from "~icons/vscode-icons/folder-type-route-opened";
import FolderScript from "~icons/vscode-icons/folder-type-script";
import FolderScriptOpen from "~icons/vscode-icons/folder-type-script-opened";
import FolderServer from "~icons/vscode-icons/folder-type-server";
import FolderServerOpen from "~icons/vscode-icons/folder-type-server-opened";
import FolderServices from "~icons/vscode-icons/folder-type-services";
import FolderServicesOpen from "~icons/vscode-icons/folder-type-services-opened";
import FolderShared from "~icons/vscode-icons/folder-type-shared";
import FolderSharedOpen from "~icons/vscode-icons/folder-type-shared-opened";
import FolderSrc from "~icons/vscode-icons/folder-type-src";
import FolderSrcOpen from "~icons/vscode-icons/folder-type-src-opened";
import FolderStyle from "~icons/vscode-icons/folder-type-style";
import FolderStyleOpen from "~icons/vscode-icons/folder-type-style-opened";
import FolderTemp from "~icons/vscode-icons/folder-type-temp";
import FolderTempOpen from "~icons/vscode-icons/folder-type-temp-opened";
import FolderTemplate from "~icons/vscode-icons/folder-type-template";
import FolderTemplateOpen from "~icons/vscode-icons/folder-type-template-opened";
import FolderTest from "~icons/vscode-icons/folder-type-test";
import FolderTestOpen from "~icons/vscode-icons/folder-type-test-opened";
import FolderTheme from "~icons/vscode-icons/folder-type-theme";
import FolderThemeOpen from "~icons/vscode-icons/folder-type-theme-opened";
import FolderTools from "~icons/vscode-icons/folder-type-tools";
import FolderToolsOpen from "~icons/vscode-icons/folder-type-tools-opened";
import FolderTypings from "~icons/vscode-icons/folder-type-typings";
import FolderTypingsOpen from "~icons/vscode-icons/folder-type-typings-opened";
import FolderVideo from "~icons/vscode-icons/folder-type-video";
import FolderVideoOpen from "~icons/vscode-icons/folder-type-video-opened";
import FolderView from "~icons/vscode-icons/folder-type-view";
import FolderViewOpen from "~icons/vscode-icons/folder-type-view-opened";
import FolderVscode from "~icons/vscode-icons/folder-type-vscode";
import FolderVscodeOpen from "~icons/vscode-icons/folder-type-vscode-opened";
import FolderWindows from "~icons/vscode-icons/folder-type-windows";
import FolderWindowsOpen from "~icons/vscode-icons/folder-type-windows-opened";
import { kindOf } from "./kinds";

type Icon = ComponentType<SVGProps<SVGSVGElement>>;
type Props = { className?: string };

/** The light version in light mode, the dark one in dark mode. */
function themed(Dark: Icon, Light: Icon): Icon {
  return ({ className, ...props }) => (
    <>
      <Light {...props} className={cn(className, "dark:hidden")} />
      <Dark {...props} className={cn(className, "hidden dark:inline")} />
    </>
  );
}

const AgentsThemed = themed(Agents, LightAgents);
const AstroThemed = themed(Astro, LightAstro);
const CodeownersThemed = themed(Codeowners, LightCodeowners);
const ConfigThemed = themed(Config, LightConfig);
const FolderFontsOpenThemed = themed(FolderFontsOpen, FolderLightFontsOpen);
const FolderFontsThemed = themed(FolderFonts, FolderLightFonts);
const FolderNodeOpenThemed = themed(FolderNodeOpen, FolderLightNodeOpen);
const FolderNodeThemed = themed(FolderNode, FolderLightNode);
const FontThemed = themed(Font, LightFont);
const IniThemed = themed(Ini, LightIni);
const JsThemed = themed(Js, LightJs);
const JsconfigThemed = themed(Jsconfig, LightJsconfig);
const Json5Themed = themed(Json5, LightJson5);
const JsonThemed = themed(Json, LightJson);
const MdxThemed = themed(Mdx, LightMdx);
const NimThemed = themed(Nim, LightNim);
const PnpmThemed = themed(Pnpm, LightPnpm);
const PrettierThemed = themed(Prettier, LightPrettier);
const ReactjsThemed = themed(Reactjs, LightReactjs);
const RustThemed = themed(Rust, LightRust);
const TestjsThemed = themed(Testjs, LightTestjs);
const TexThemed = themed(Tex, LightTex);
const TomlThemed = themed(Toml, LightToml);
const ViteThemed = themed(Vite, LightVite);
const VitestThemed = themed(Vitest, LightVitest);
const YamlThemed = themed(Yaml, LightYaml);

/** Whole file names, in lower case. */
const byName: Record<string, Icon> = {
  dockerfile: Docker,
  containerfile: Docker,
  ".dockerignore": Docker,
  "package.json": Npm,
  "package-lock.json": Npm,
  ".npmrc": Npm,
  ".npmignore": Npm,
  "pnpm-lock.yaml": PnpmThemed,
  "pnpm-workspace.yaml": PnpmThemed,
  "yarn.lock": Yarn,
  ".yarnrc": Yarn,
  ".yarnrc.yml": Yarn,
  "bun.lock": Bun,
  "bun.lockb": Bun,
  "go.mod": GoPackage,
  "go.sum": GoPackage,
  "go.work": GoWork,
  "go.work.sum": GoWork,
  ".gitignore": Git,
  ".gitattributes": Git,
  ".gitmodules": Git,
  ".gitkeep": Git,
  justfile: Just,
  ".justfile": Just,
  procfile: Procfile,
  caddyfile: Caddy,
  "requirements.txt": Pip,
  gemfile: Bundler,
  "gemfile.lock": Bundler,
  "claude.md": Claude,
  "agents.md": AgentsThemed,
  "robots.txt": Robots,
  "favicon.ico": Favicon,
  codeowners: CodeownersThemed,
  ".prettierrc": PrettierThemed,
  ".prettierignore": PrettierThemed,
  ".oxlintrc.json": Oxlint,
  ".vscode": Vscode,
};

/** Patterns on the lower-case name, tried in order after byName. */
const byPattern: [RegExp, Icon][] = [
  [/^\.env(\..+)?$/, Dotenv],
  [/^(docker-)?compose(\..+)?\.ya?ml$/, Docker],
  [/^dockerfile\./, Docker],
  [/^tsconfig(\..+)?\.json$/, Tsconfig],
  [/^jsconfig(\..+)?\.json$/, JsconfigThemed],
  [/^vite\.config\./, ViteThemed],
  [/^vitest\.config\./, VitestThemed],
  [/^eslint\.config\.|^\.eslintrc/, Eslint],
  [/^readme(\.|$)/, Readme],
  [/^(license|licence|copying)(\.|$)/, License],
  [/^changelog(\.|$)/, Changelog],
  [/^contributing(\.|$)/, Contributing],
  [/\.d\.[cm]?ts$/, Typescriptdef],
  [/\.(test|spec)\.[cm]?tsx?$/, Testts],
  [/\.(test|spec)\.[cm]?jsx?$/, TestjsThemed],
];

/** Extensions, in lower case. */
const byExtension: Record<string, Icon> = {
  ts: Typescript,
  mts: Typescript,
  cts: Typescript,
  tsx: Reactts,
  js: JsThemed,
  mjs: JsThemed,
  cjs: JsThemed,
  jsx: ReactjsThemed,
  json: JsonThemed,
  jsonc: JsonThemed,
  jsonl: JsonThemed,
  ndjson: JsonThemed,
  json5: Json5Themed,
  yaml: YamlThemed,
  yml: YamlThemed,
  toml: TomlThemed,
  xml: Xml,
  plist: Xml,
  ini: IniThemed,
  conf: ConfigThemed,
  cfg: ConfigThemed,
  properties: ConfigThemed,
  md: Markdown,
  markdown: Markdown,
  mdx: MdxThemed,
  txt: Text,
  rst: Rest,
  tex: TexThemed,
  bib: TexThemed,
  log: Log,
  csv: Csv,
  tsv: Csv,
  pdf: Pdf2,
  doc: Word,
  docx: Word,
  odt: Word,
  rtf: Word,
  pages: Word,
  xls: Excel,
  xlsx: Excel,
  ods: Excel,
  numbers: Excel,
  ppt: Powerpoint,
  pptx: Powerpoint,
  odp: Powerpoint,
  epub: Epub,
  html: Html,
  htm: Html,
  xhtml: Html,
  css: Css,
  scss: Scss,
  sass: Sass,
  less: Less,
  vue: Vue,
  svelte: Svelte,
  astro: AstroThemed,
  go: Go,
  py: Python,
  pyi: Python,
  pyw: Python,
  ipynb: Jupyter,
  rs: RustThemed,
  java: Java,
  class: Class,
  jar: Jar,
  kt: Kotlin,
  kts: Kotlin,
  swift: Swift,
  c: C,
  h: Cheader,
  cc: Cpp,
  cpp: Cpp,
  cxx: Cpp,
  "c++": Cpp,
  hh: Cppheader,
  hpp: Cppheader,
  hxx: Cppheader,
  m: Objectivec,
  cs: Csharp,
  rb: Ruby,
  php: Php,
  lua: Lua,
  pl: Perl,
  pm: Perl,
  r: R,
  jl: Julia,
  dart: Dartlang,
  scala: Scala,
  sc: Scala,
  hs: Haskell,
  ex: Elixir,
  exs: Elixir,
  erl: Erlang,
  clj: Clojure,
  cljs: Clojure,
  cljc: Clojure,
  edn: Clojure,
  ml: Ocaml,
  mli: Ocaml,
  zig: Zig,
  nim: NimThemed,
  nix: Nix,
  sql: Sql,
  db: Sqlite,
  sqlite: Sqlite,
  sqlite3: Sqlite,
  graphql: Graphql,
  gql: Graphql,
  proto: Protobuf,
  tf: Terraform,
  tfvars: Terraform,
  sh: Shell,
  bash: Shell,
  fish: Shell,
  zsh: Zsh,
  ps1: Powershell,
  psm1: Powershell,
  bat: Bat,
  cmd: Bat,
  diff: Diff,
  wasm: Wasm,
  wat: Wasm,
  svg: Svg,
  png: Image,
  jpg: Image,
  jpeg: Image,
  gif: Image,
  webp: Image,
  bmp: Image,
  ico: Image,
  tif: Image,
  tiff: Image,
  heic: Image,
  heif: Image,
  avif: Avif,
  psd: Photoshop,
  ai: Ai,
  sketch: Sketch,
  blend: Blender,
  drawio: Drawio,
  excalidraw: Excalidraw,
  mp4: Video,
  m4v: Video,
  mov: Video,
  mkv: Video,
  webm: Video,
  avi: Video,
  wmv: Video,
  mp3: Audio,
  m4a: Audio,
  aac: Audio,
  flac: Audio,
  ogg: Audio,
  oga: Audio,
  opus: Audio,
  wav: Audio,
  aiff: Audio,
  zip: Zip,
  tar: Zip,
  gz: Zip,
  tgz: Zip,
  bz2: Zip,
  xz: Zip,
  zst: Zip,
  "7z": Zip,
  rar: Zip,
  ttf: FontThemed,
  otf: FontThemed,
  woff: FontThemed,
  woff2: FontThemed,
  bin: Binary,
  exe: Binary,
  dll: Binary,
  so: Binary,
  dylib: Binary,
  o: Binary,
  vim: Vim,
};

/** By kind (kinds.ts), for a file whose name says nothing. */
const byKind: Partial<Record<ReturnType<typeof kindOf>, Icon>> = {
  image: Image,
  video: Video,
  audio: Audio,
  pdf: Pdf2,
  markdown: Markdown,
  html: Html,
  table: Csv,
  text: Text,
};

/** Folder names, in lower case: closed and open. */
const folders: Record<string, [Icon, Icon]> = {
  src: [FolderSrc, FolderSrcOpen],
  source: [FolderSrc, FolderSrcOpen],
  docs: [FolderDocs, FolderDocsOpen],
  doc: [FolderDocs, FolderDocsOpen],
  documents: [FolderDocs, FolderDocsOpen],
  documentation: [FolderDocs, FolderDocsOpen],
  images: [FolderImages, FolderImagesOpen],
  image: [FolderImages, FolderImagesOpen],
  img: [FolderImages, FolderImagesOpen],
  pictures: [FolderImages, FolderImagesOpen],
  photos: [FolderImages, FolderImagesOpen],
  screenshots: [FolderImages, FolderImagesOpen],
  wallpapers: [FolderImages, FolderImagesOpen],
  assets: [FolderAsset, FolderAssetOpen],
  audio: [FolderAudio, FolderAudioOpen],
  music: [FolderAudio, FolderAudioOpen],
  sounds: [FolderAudio, FolderAudioOpen],
  podcasts: [FolderAudio, FolderAudioOpen],
  video: [FolderVideo, FolderVideoOpen],
  videos: [FolderVideo, FolderVideoOpen],
  movies: [FolderVideo, FolderVideoOpen],
  fonts: [FolderFontsThemed, FolderFontsOpenThemed],
  font: [FolderFontsThemed, FolderFontsOpenThemed],
  test: [FolderTest, FolderTestOpen],
  tests: [FolderTest, FolderTestOpen],
  __tests__: [FolderTest, FolderTestOpen],
  spec: [FolderTest, FolderTestOpen],
  specs: [FolderTest, FolderTestOpen],
  dist: [FolderDist, FolderDistOpen],
  build: [FolderDist, FolderDistOpen],
  out: [FolderDist, FolderDistOpen],
  bin: [FolderDist, FolderDistOpen],
  public: [FolderPublic, FolderPublicOpen],
  static: [FolderPublic, FolderPublicOpen],
  config: [FolderConfig, FolderConfigOpen],
  configs: [FolderConfig, FolderConfigOpen],
  conf: [FolderConfig, FolderConfigOpen],
  ".config": [FolderConfig, FolderConfigOpen],
  etc: [FolderConfig, FolderConfigOpen],
  settings: [FolderConfig, FolderConfigOpen],
  scripts: [FolderScript, FolderScriptOpen],
  script: [FolderScript, FolderScriptOpen],
  node_modules: [FolderNodeThemed, FolderNodeOpenThemed],
  ".git": [FolderGit, FolderGitOpen],
  ".github": [FolderGithub, FolderGithubOpen],
  ".vscode": [FolderVscode, FolderVscodeOpen],
  ".idea": [FolderIdea, FolderIdeaOpen],
  server: [FolderServer, FolderServerOpen],
  servers: [FolderServer, FolderServerOpen],
  client: [FolderClient, FolderClientOpen],
  api: [FolderApi, FolderApiOpen],
  app: [FolderApp, FolderAppOpen],
  apps: [FolderApp, FolderAppOpen],
  components: [FolderComponent, FolderComponentOpen],
  component: [FolderComponent, FolderComponentOpen],
  lib: [FolderLibrary, FolderLibraryOpen],
  libs: [FolderLibrary, FolderLibraryOpen],
  library: [FolderLibrary, FolderLibraryOpen],
  vendor: [FolderLibrary, FolderLibraryOpen],
  temp: [FolderTemp, FolderTempOpen],
  tmp: [FolderTemp, FolderTempOpen],
  cache: [FolderTemp, FolderTempOpen],
  ".cache": [FolderTemp, FolderTempOpen],
  log: [FolderLog, FolderLogOpen],
  logs: [FolderLog, FolderLogOpen],
  db: [FolderDb, FolderDbOpen],
  database: [FolderDb, FolderDbOpen],
  databases: [FolderDb, FolderDbOpen],
  data: [FolderDb, FolderDbOpen],
  docker: [FolderDocker, FolderDockerOpen],
  ".docker": [FolderDocker, FolderDockerOpen],
  templates: [FolderTemplate, FolderTemplateOpen],
  template: [FolderTemplate, FolderTemplateOpen],
  styles: [FolderStyle, FolderStyleOpen],
  style: [FolderStyle, FolderStyleOpen],
  css: [FolderStyle, FolderStyleOpen],
  themes: [FolderTheme, FolderThemeOpen],
  theme: [FolderTheme, FolderThemeOpen],
  tools: [FolderTools, FolderToolsOpen],
  utils: [FolderTools, FolderToolsOpen],
  notebooks: [FolderNotebooks, FolderNotebooksOpen],
  private: [FolderPrivate, FolderPrivateOpen],
  secrets: [FolderPrivate, FolderPrivateOpen],
  mocks: [FolderMock, FolderMockOpen],
  mock: [FolderMock, FolderMockOpen],
  __mocks__: [FolderMock, FolderMockOpen],
  fixtures: [FolderMock, FolderMockOpen],
  models: [FolderModel, FolderModelOpen],
  model: [FolderModel, FolderModelOpen],
  plugins: [FolderPlugin, FolderPluginOpen],
  plugin: [FolderPlugin, FolderPluginOpen],
  extensions: [FolderPlugin, FolderPluginOpen],
  hooks: [FolderHook, FolderHookOpen],
  locales: [FolderLocale, FolderLocaleOpen],
  locale: [FolderLocale, FolderLocaleOpen],
  i18n: [FolderLocale, FolderLocaleOpen],
  lang: [FolderLocale, FolderLocaleOpen],
  types: [FolderTypings, FolderTypingsOpen],
  typings: [FolderTypings, FolderTypingsOpen],
  "@types": [FolderTypings, FolderTypingsOpen],
  packages: [FolderPackage, FolderPackageOpen],
  include: [FolderInclude, FolderIncludeOpen],
  android: [FolderAndroid, FolderAndroidOpen],
  ios: [FolderIos, FolderIosOpen],
  macos: [FolderMacos, FolderMacosOpen],
  mac: [FolderMacos, FolderMacosOpen],
  windows: [FolderWindows, FolderWindowsOpen],
  linux: [FolderLinux, FolderLinuxOpen],
  venv: [FolderPython, FolderPythonOpen],
  ".venv": [FolderPython, FolderPythonOpen],
  __pycache__: [FolderPython, FolderPythonOpen],
  services: [FolderServices, FolderServicesOpen],
  middleware: [FolderMiddleware, FolderMiddlewareOpen],
  routes: [FolderRoute, FolderRouteOpen],
  route: [FolderRoute, FolderRouteOpen],
  views: [FolderView, FolderViewOpen],
  pages: [FolderView, FolderViewOpen],
  shared: [FolderShared, FolderSharedOpen],
  common: [FolderShared, FolderSharedOpen],
  certs: [FolderCertificate, FolderCertificateOpen],
  certificates: [FolderCertificate, FolderCertificateOpen],
  ssl: [FolderCertificate, FolderCertificateOpen],
  binaries: [FolderBinary, FolderBinaryOpen],
};

/** A file's icon, by its name, else its type. */
export function FileIcon({ name, type = "", ...props }: { name: string; type?: string } & Props) {
  const n = name.toLowerCase();
  const dot = n.lastIndexOf(".");
  const Icon =
    byName[n] ??
    byPattern.find(([re]) => re.test(n))?.[1] ??
    (dot > 0 ? byExtension[n.slice(dot + 1)] : undefined) ??
    byKind[kindOf(type, name)] ??
    DefaultFile;
  return <Icon {...props} />;
}

/** A folder's icon, by its name; open shows it opened, as in an expanded tree. */
export function FolderIcon({ name, open = false, ...props }: { name: string; open?: boolean } & Props) {
  const Icon = (folders[name.toLowerCase()] ?? [DefaultFolder, DefaultFolderOpen])[open ? 1 : 0];
  return <Icon {...props} />;
}
