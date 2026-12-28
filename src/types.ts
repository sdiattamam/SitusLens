export interface HeadingNode {
  tag: string;
  text: string;
}

export interface ImageSample {
  src: string;
  alt: string;
}

export interface LayoutBlock {
  type: 'header' | 'nav' | 'hero' | 'section' | 'article' | 'aside' | 'form' | 'footer';
  heading: string;
  summary: string;
  linkCount: number;
  imageCount: number;
  buttonCount: number;
  childItems: string[];
}

export interface LandmarksMap {
  header: number;
  nav: number;
  main: number;
  section: number;
  article: number;
  aside: number;
  footer: number;
  form: number;
}

export interface TagCount {
  tag: string;
  count: number;
}

export interface PageAnalysis {
  url: string;
  sourceMode: 'url' | 'html';
  statusCode: number;
  contentType: string;
  title: string;
  description: string;
  lang: string;
  viewportMeta: string;
  canonical: string;
  ogTitle: string;
  ogDescription: string;
  ogImage: string;
  bytes: number;
  totalElements: number;
  headings: HeadingNode[];
  stylesheets: string[];
  scripts: string[];
  inlineScripts: number;
  imagesCount: number;
  imagesMissingAlt: number;
  imagesSample: ImageSample[];
  links: {
    internal: number;
    external: number;
    total: number;
  };
  landmarks: LandmarksMap;
  topTags: TagCount[];
  colors: string[];
  fonts: string[];
  techStack: string[];
  layoutBlocks: LayoutBlock[];
  htmlSnippet: string;
  sanitizedPreviewHtml: string;
  capturedAt: string;
}

export interface BlueprintComponent {
  name: string;
  purpose: string;
  layer: string;
  priority: string;
}

export interface BlueprintRecommendation {
  category: string;
  finding: string;
  action: string;
}

export interface AiBlueprint {
  summary: string;
  architecture: {
    frontend: string;
    backend: string;
    styling: string;
    dataLayer: string;
    deployment: string;
  };
  folderStructure: string[];
  components: BlueprintComponent[];
  apiEndpoints: string[];
  roadmap: string[];
  recommendations: BlueprintRecommendation[];
  blueprintMarkdown: string;
}

export interface DeployFile {
  path: string;
  name: string;
  language: string;
  description: string;
  content: string;
  sizeBytes: number;
}
