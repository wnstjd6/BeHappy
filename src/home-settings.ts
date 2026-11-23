import catalog from "../server/home-catalog.json";

export type HomeBlock = keyof typeof catalog.blocks;
export type HomeTheme = keyof typeof catalog.themes;
export type HomeLayout = {
  blocks: HomeBlock[];
  theme: HomeTheme;
  revision: number;
};
export const blockLabels = catalog.blocks;
export const themes = catalog.themes;
export const blockIds = Object.keys(blockLabels) as HomeBlock[];
export const themeIds = Object.keys(themes) as HomeTheme[];
export const defaultHome: HomeLayout = {
  theme: "sprout",
  blocks: catalog.defaultBlocks as HomeBlock[],
  revision: 0,
};
