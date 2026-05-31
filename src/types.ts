export type StylePreset = "cute" | "bold" | "detailed" | "simple";
export type PageLayout = "1:1" | "3:4" | "4:3";

export interface PageStructure {
  pageNumber: number;
  title: string;
  visualDescription: string;
  imagePrompt: string;
  generatedImageUrl?: string;
  status: "idle" | "generating" | "success" | "error";
  errorMessage?: string;
}

export interface BookPlan {
  bookTitle: string;
  theme: string;
  childName: string;
  stylePreset: StylePreset;
  layout: PageLayout;
  pages: PageStructure[];
}
