import { StylePreset, PageLayout } from "../types";

export interface ThemePreset {
  id: string;
  name: string;
  emoji: string;
  theme: string;
  style: StylePreset;
  layout: PageLayout;
  suggestedName: string;
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: "space-dinos",
    name: "Space Dinosaurs",
    emoji: "🦖☄️",
    theme: "space dinosaurs driving spacesuits and flying on comets near cartoon planets",
    style: "cute",
    layout: "3:4",
    suggestedName: "Leo",
  },
  {
    id: "unicorn-forest",
    name: "Magical Unicorn Forest",
    emoji: "🦄✨",
    theme: "magical unicorns playing with woodland fairies near sparkling mushrooms and rainbow rivers",
    style: "cute",
    layout: "3:4",
    suggestedName: "Lily",
  },
  {
    id: "underwater-castle",
    name: "Ocean Castle Quest",
    emoji: "🏰🧜‍♀️",
    theme: "friendly mermaids and cute happy octopuses defending a coral castle against silly crab knights",
    style: "simple",
    layout: "4:3",
    suggestedName: "Max",
  },
  {
    id: "racing-pets",
    name: "Safari Racing League",
    emoji: "🏎️🐯",
    theme: "cute safari animals racing in soapbox cars and go-karts around a winding jungle racetrack",
    style: "bold",
    layout: "4:3",
    suggestedName: "Zoe",
  },
  {
    id: "magic-academy",
    name: "Wizard Academy Pets",
    emoji: "🧙‍♂️🧹",
    theme: "cute wizard puppies and kitten familiars learning to brew starry bubbling potions and ride brooms",
    style: "detailed",
    layout: "3:4",
    suggestedName: "Oliver",
  },
];

export const STYLE_PRESETS = [
  {
    id: "simple",
    name: "Toddler Lines (Simple)",
    description: "Thicker contours, wide open coloring areas, extremely cute and simple characters.",
  },
  {
    id: "cute",
    name: "Whimsical & Cute (Kawaii)",
    description: "Warm, round cheeks, happy smiles, high-contrast adorable animations.",
  },
  {
    id: "bold",
    name: "Bold Contours (Cartoon)",
    description: "Modern, solid black vector boundaries, flat comic layouts.",
  },
  {
    id: "detailed",
    name: "Scenic Details (Older Kids)",
    description: "More fine boundaries, complete decorative backgrounds for skilled colorists.",
  },
];

export const LAYOUT_PRESETS = [
  { id: "3:4", name: "Vertical (Portrait)", class: "aspect-[3/4]" },
  { id: "4:3", name: "Horizontal (Landscape)", class: "aspect-[4/3]" },
  { id: "1:1", name: "Square", class: "aspect-square" },
];

export const LOADING_PUNS = [
  "💡 Brainstorming whimsical characters...",
  "🦖 Dusting comet tails off of T-Rexes...",
  "🎨 Setting the contrast dial to perfect 'crayon mode'...",
  "🌟 Inflating starry astronaut helmets...",
  "🪄 Polishing the magical unicorn wings...",
  "🐚 Sending happy octopuses to deep diver basic training...",
  "✏️ Sharpening the virtual black markers...",
  "🏁 Tuning Go-Kart engines for jungle cheetahs...",
  "🪄 Warming up starry bubbling cauldrons...",
];
