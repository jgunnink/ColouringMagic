import React, { useState, useEffect } from "react";
import {
  Sparkles,
  Download,
  Wand2,
  Paintbrush,
  ArrowLeft,
  RefreshCw,
  Smile,
  BookOpen,
  Printer,
  Star,
  Heart,
  CheckCircle2,
  AlertTriangle,
  RotateCw,
  Eye,
  Info,
  Layers
} from "lucide-react";
import { THEME_PRESETS, STYLE_PRESETS, LAYOUT_PRESETS, LOADING_PUNS } from "./components/ThemePresets";
import { generateColoringBookPDF, CoverSettings } from "./components/PDFGenerator";
import { BookPlan, PageStructure, StylePreset, PageLayout } from "./types";

export default function App() {
  // Input fields for Custom Builder
  const [childName, setChildName] = useState("");
  const [theme, setTheme] = useState("");
  const [stylePreset, setStylePreset] = useState<StylePreset>("cute");
  const [layout, setLayout] = useState<PageLayout>("3:4");
  const [pageCount, setPageCount] = useState<number>(5);

  // Global app states
  const [bookPlan, setBookPlan] = useState<BookPlan | null>(null);
  const [isLoadingPlan, setIsLoadingPlan] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);

  // Loading animation message rolling state
  const [loadingMessage, setLoadingMessage] = useState(LOADING_PUNS[0]);

  // Cover settings state
  const [coverSettings, setCoverSettings] = useState<CoverSettings>({
    decoratorStyle: "stars",
    customMessage: "Made with love especially for you! Grab your brightest crayons and markers to color in your personalized coloring book adventure.",
  });

  // Lightbox / Zoom view modal
  const [activeZoomPage, setActiveZoomPage] = useState<PageStructure | null>(null);

  // Track if overall generation loop is running
  const [isGeneratingAll, setIsGeneratingAll] = useState(false);

  // Keep changing loading messages during plan loading
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isLoadingPlan) {
      interval = setInterval(() => {
        const randIdx = Math.floor(Math.random() * LOADING_PUNS.length);
        setLoadingMessage(LOADING_PUNS[randIdx]);
      }, 3000);
    }
    return () => clearInterval(interval);
  }, [isLoadingPlan]);

  // Pre-load a preset config
  const handleSelectPreset = (presetId: string) => {
    const selected = THEME_PRESETS.find((p) => p.id === presetId);
    if (selected) {
      setChildName(selected.suggestedName);
      setTheme(selected.theme);
      setStylePreset(selected.style);
      setLayout(selected.layout);
    }
  };

  // Stage 1: Call API to create the coloring page descriptions based on inputs
  const handleGenerateBookPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!childName.trim() || !theme.trim()) return;

    setIsLoadingPlan(true);
    setPlanError(null);
    setBookPlan(null);

    try {
      const response = await fetch("/api/generate-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          theme: theme.trim(),
          childName: childName.trim(),
          stylePreset,
          pageCount,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || data.error || "Failed to customize your coloring book story.");
      }

      const initialPages: PageStructure[] = data.pages.map((p: any) => ({
        pageNumber: p.pageNumber,
        title: p.title,
        visualDescription: p.visualDescription,
        imagePrompt: p.imagePrompt,
        status: "idle",
      }));

      // Adjust cover style randomly/relevantly
      let initialCoverStyle: "stars" | "bubbles" | "forest" | "simple" = "stars";
      if (theme.toLowerCase().includes("sea") || theme.toLowerCase().includes("water")) {
        initialCoverStyle = "bubbles";
      } else if (theme.toLowerCase().includes("jungle") || theme.toLowerCase().includes("tree") || theme.toLowerCase().includes("fairy")) {
        initialCoverStyle = "forest";
      }

      setCoverSettings({
        decoratorStyle: initialCoverStyle,
        customMessage: `Made with love especially for ${childName}! Grab your brightest crayons and markers to color in your personalized children's adventure about ${theme.trim()}.`,
      });

      const newPlan: BookPlan = {
        bookTitle: data.bookTitle,
        theme: theme.trim(),
        childName: childName.trim(),
        stylePreset,
        layout,
        pages: initialPages,
      };

      setBookPlan(newPlan);

      // Instantly start generating their illustrations sequentially
      triggerSequentialGeneration(newPlan);
    } catch (err: any) {
      console.error(err);
      setPlanError(err.message || "Something went wrong. Let's try again!");
    } finally {
      setIsLoadingPlan(false);
    }
  };

  // Sequentially queries our API for each block illustration
  const triggerSequentialGeneration = async (currentPlan: BookPlan) => {
    if (!currentPlan) return;
    setIsGeneratingAll(true);

    // Deep copy current plan to operate state
    const updatedPlan = { ...currentPlan };

    for (let i = 0; i < updatedPlan.pages.length; i++) {
      const currentPage = updatedPlan.pages[i];
      if (currentPage.status === "success") continue; // skip already completed pages

      // Update current index status to generating
      updatedPlan.pages[i] = {
        ...currentPage,
        status: "generating",
      };
      setBookPlan({ ...updatedPlan });

      try {
        const response = await fetch("/api/generate-page-image", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt: currentPage.imagePrompt,
            aspectRatio: updatedPlan.layout,
          }),
        });

        const data = await response.json();
        if (!response.ok || !data.success) {
          throw new Error(data.message || "Error generating drawing.");
        }

        updatedPlan.pages[i] = {
          ...currentPage,
          status: "success",
          generatedImageUrl: data.imageUrl,
        };
      } catch (err: any) {
        console.error(`Page ${currentPage.pageNumber} layout error:`, err);
        updatedPlan.pages[i] = {
          ...currentPage,
          status: "error",
          errorMessage: err.message || "Failed to sketch image.",
        };
      }

      setBookPlan({ ...updatedPlan });
    }

    setIsGeneratingAll(false);
  };

  // Re-run the image generator for an individual single page ("Re-roll")
  const handleRegenerateSinglePage = async (pageIdx: number) => {
    if (!bookPlan) return;

    const updatedPlan = { ...bookPlan };
    const targetPage = updatedPlan.pages[pageIdx];

    updatedPlan.pages[pageIdx] = {
      ...targetPage,
      status: "generating",
      errorMessage: undefined,
    };
    setBookPlan({ ...updatedPlan });

    try {
      // Append some stylistic randomness so they get a distinct illustration during re-rolls
      const extraRandomizers = [
        "different layout composition",
        "new charming cartoon details",
        "fun playful background additions",
        "alternative centered scenery",
      ];
      const selectedRand = extraRandomizers[Math.floor(Math.random() * extraRandomizers.length)];
      
      const modifiedPrompt = `${targetPage.imagePrompt}, featuring ${selectedRand}`;

      const response = await fetch("/api/generate-page-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: modifiedPrompt,
          aspectRatio: bookPlan.layout,
        }),
      });

      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || "Failed to generate picture.");
      }

      updatedPlan.pages[pageIdx] = {
        ...targetPage,
        status: "success",
        generatedImageUrl: data.imageUrl,
      };
    } catch (err: any) {
      console.error(err);
      updatedPlan.pages[pageIdx] = {
        ...targetPage,
        status: "error",
        errorMessage: err.message || "Failed to re-sketch illustration.",
      };
    }

    setBookPlan({ ...updatedPlan });
  };

  // Save PDF trigger
  const [isExportingPDF, setIsExportingPDF] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const handleDownloadPDF = async () => {
    if (!bookPlan) return;
    setIsExportingPDF(true);
    setExportError(null);

    try {
      await generateColoringBookPDF(bookPlan, coverSettings);
    } catch (err: any) {
      console.error(err);
      setExportError("Crayon rendering error: Please make sure all images are finished loading before exporting!");
    } finally {
      setIsExportingPDF(false);
    }
  };

  const completedPagesCount = bookPlan?.pages.filter((p) => p.status === "success").length || 0;
  const isBookComplete = bookPlan ? completedPagesCount === bookPlan.pages.length : false;

  return (
    <div className="min-h-screen bg-[#FFF9E6] font-sans selection:bg-[#FFEAA7] flex flex-col text-[#2D3436]">
      {/* Dynamic Animated Cartoon Header bar */}
      <header className="bg-white border-b-8 border-[#2D3436] py-5 px-4 md:px-8 shadow-md flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 bg-[#FF6B6B] rounded-2xl flex items-center justify-center shadow-[0_4px_0_#2D3436] border-4 border-[#2D3436] transform -rotate-3 animate-bounce">
            <Paintbrush className="h-7 w-7 text-white stroke-[2.5]" />
          </div>
          <div>
            <h1 className="font-display text-2xl md:text-3xl font-black tracking-tight text-[#2D3436] uppercase">
              Coloring<span className="text-[#FF6B6B] drop-shadow-xs">Magic</span>
            </h1>
            <p className="text-xs text-[#FF6B6B] font-black uppercase tracking-widest leading-none">
              Adventure Generator
            </p>
          </div>
        </div>
        
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button 
            type="button"
            onClick={() => handleSelectPreset("space-dinos")}
            className="px-5 py-2 text-xs bg-[#FF9F43] text-white rounded-full font-black border-2 border-black shadow-[0_3px_0_#E67E22] hover:bg-[#ffa754] active:translate-y-0.5 active:shadow-[0_1px_0_#E67E22] transition-all cursor-pointer"
          >
            SPACE DINOS 🦕
          </button>
          
          <button 
            type="button"
            onClick={() => handleSelectPreset("unicorn-forest")}
            className="px-5 py-2 text-xs bg-[#4ECDC4] text-white rounded-full font-black border-2 border-black shadow-[0_3px_0_#36B4A8] hover:bg-[#5ed8cf] active:translate-y-0.5 active:shadow-[0_1px_0_#36B4A8] transition-all cursor-pointer"
          >
            UNICORNS 🦄
          </button>

          <span className="hidden lg:inline-flex items-center gap-1.5 text-[11px] font-mono bg-[#FFEAA7] text-[#2D3436] py-1 px-3 rounded-full border-2 border-[#2D3436] font-bold">
            <span className="h-2 w-2 rounded-full bg-emerald-500 inline-block animate-pulse"></span>
            IMAGEN V2.5
          </span>
        </div>
      </header>

      <main className="flex-grow max-w-7xl w-full mx-auto px-4 py-8 md:py-12 flex flex-col">
        {/* =======================================================
            SCREEN 1: THE CONFIGURATION STUDIO (VIBRANT THEME)
           ======================================================= */}
        {!bookPlan && (
          <div className="max-w-4xl mx-auto space-y-10 w-full">
            {/* Playful Banner */}
            <div className="bg-[#FFEAA7] rounded-[40px] p-6 md:p-8 border-8 border-[#2D3436] relative overflow-hidden shadow-xl">
              <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none translate-x-12 translate-y-12 select-none">
                <Smile className="h-64 w-64 text-[#FF6B6B]" />
              </div>
              
              <div className="max-w-2xl space-y-3 relative z-10">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-black text-white bg-[#FF6B6B] border-2 border-[#2D3436] rounded-full uppercase tracking-wider">
                  <Sparkles className="h-3 w-3" /> Magic Illustrator
                </span>
                
                <h2 className="font-display text-2xl md:text-4xl font-black text-[#2D3436] leading-tight uppercase">
                  Let's create a custom coloring storybook!
                </h2>
                
                <p className="text-[#2D3436] font-bold text-sm md:text-base leading-relaxed">
                  Enter any fantasy theme and a child's name. Our AI assistant will instantly plan and sketch 5 magical coloring-ready scenes, compiled into a printable PDF with a personalized cover page!
                </p>
              </div>
            </div>

            {/* Quick Presets Section */}
            <div className="space-y-4">
              <h3 className="font-display text-xl font-black text-[#2D3436] flex items-center gap-2 uppercase tracking-tight">
                <Star className="text-[#FF9F43] fill-[#FF9F43] h-6 w-6" /> Quick Start Presets
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                {THEME_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    onClick={() => handleSelectPreset(preset.id)}
                    className="group bg-white rounded-3xl p-5 border-4 border-[#2D3436] text-left hover:bg-yellow-50 hover:shadow-[4px_4px_0_#2D3436] active:translate-y-0.5 transition-all duration-200 flex flex-col justify-between min-h-36 shadow-md cursor-pointer"
                    id={`preset-${preset.id}`}
                  >
                    <div className="space-y-2">
                      <div className="text-3xl group-hover:scale-110 transition-transform duration-250">
                        {preset.emoji}
                      </div>
                      <div className="font-display font-black text-[#2D3436] text-sm uppercase leading-tight">
                        {preset.name}
                      </div>
                      <div className="text-xs text-stone-500 font-bold">
                        For {preset.suggestedName}
                      </div>
                    </div>
                    <div className="mt-3 text-[10px] font-black text-[#FF6B6B] group-hover:text-[#EE5253] uppercase tracking-wider">
                      Load Setup ✨
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Main Interactive Form Card: Vibrant styling */}
            <div className="bg-white rounded-[40px] border-8 border-[#FFEAA7] shadow-2xl p-6 md:p-10 space-y-8">
              <h3 className="font-display text-2xl font-black text-[#2D3436] flex items-center gap-2 pb-4 border-b-4 border-[#F1F2F6] uppercase">
                <Layers className="text-[#4ECDC4] h-6 w-6" /> Design Book Settings
              </h3>

              <form onSubmit={handleGenerateBookPlan} className="space-y-8">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  {/* Name field */}
                  <div className="space-y-3">
                    <label className="block text-sm font-black text-[#2D3436] uppercase tracking-wider">
                      👦 1. Child's Name
                    </label>
                    <input
                      type="text"
                      className="w-full px-6 py-4 bg-[#F7F9FA] border-4 border-[#4ECDC4] rounded-2xl text-lg font-bold outline-hidden focus:ring-4 ring-[#4ECDC4]/20 text-stone-850"
                      placeholder="e.g. Leo, Chloe, Aaron"
                      value={childName}
                      onChange={(e) => setChildName(e.target.value)}
                      maxLength={20}
                      required
                    />
                    <p className="text-xs text-[#2D3436]/60 font-semibold">
                      This will build hollow bold outlines on the cover for the child to color!
                    </p>
                  </div>

                  {/* Themes Selector */}
                  <div className="space-y-3">
                    <label className="block text-sm font-black text-[#2D3436] uppercase tracking-wider">
                      🎬 2. Dream Theme / Storyline
                    </label>
                    <input
                      type="text"
                      className="w-full px-6 py-4 bg-[#F7F9FA] border-4 border-[#4ECDC4] rounded-2xl text-lg font-bold outline-hidden focus:ring-4 ring-[#4ECDC4]/20 text-stone-850"
                      placeholder="e.g. astronaut dinosaurs on mars driving spaceships..."
                      value={theme}
                      onChange={(e) => setTheme(e.target.value)}
                      maxLength={180}
                      required
                    />
                    <p className="text-xs text-[#2D3436]/60 font-semibold">
                      Be wild, funny, or majestic! e.g. <em>"flying puppies looking for candy stars"</em>
                    </p>
                  </div>
                </div>

                {/* Creative Style Preset Multi-Buttons */}
                <div className="space-y-4">
                  <label className="block text-sm font-black text-[#2D3436] uppercase tracking-wider">
                    📐 3. Illustration Contrast Style
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {STYLE_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setStylePreset(preset.id as StylePreset)}
                        className={`p-5 rounded-2xl text-left border-4 transition-all duration-200 active:scale-98 relative overflow-hidden flex flex-col justify-between gap-1.5 cursor-pointer ${
                          stylePreset === preset.id
                            ? "border-[#2D3436] bg-[#FFEAA7] shadow-[4px_4px_0_#2D3436]"
                            : "border-stone-250 bg-white hover:border-[#2D3436]"
                        }`}
                      >
                        {stylePreset === preset.id && (
                          <div className="absolute right-2.5 top-2.5 bg-[#FF6B6B] text-white rounded-full p-0.5 border-2 border-black">
                            <CheckCircle2 className="h-3 w-3" />
                          </div>
                        )}
                        <div className="font-display font-black text-[#2D3436] text-sm uppercase">
                          {preset.name}
                        </div>
                        <div className="text-xs text-stone-600 font-bold leading-tight">
                          {preset.description}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Aspect Ratio Setup */}
                <div className="space-y-4">
                  <label className="block text-sm font-black text-[#2D3436] uppercase tracking-wider">
                    📄 4. Paper Layout (Page Orientation)
                  </label>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {LAYOUT_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setLayout(preset.id as PageLayout)}
                        className={`py-4 px-6 rounded-2xl border-4 font-black uppercase tracking-wide transition-all cursor-pointer ${
                          layout === preset.id
                            ? "border-black bg-[#4ECDC4] text-white shadow-[4px_4px_0_#2D3436]"
                            : "border-stone-250 bg-white hover:border-black text-[#2D3436]"
                        }`}
                      >
                        {preset.name}
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-stone-500 font-semibold">
                    Portrait fits traditional tall binders; Landscape or Square is optimal for wide desktop drawing.
                  </p>
                </div>

                {/* 5. Number of Coloring Pages */}
                <div className="space-y-4">
                  <label className="block text-sm font-black text-[#2D3436] uppercase tracking-wider">
                    📚 5. Number of Coloring Pages
                  </label>
                  <div className="flex items-center gap-4 bg-[#F7F9FA] border-4 border-[#2D3436] p-4 rounded-3xl max-w-xs shadow-[2px_2px_0_#2D3436]">
                    <button
                      type="button"
                      onClick={() => setPageCount(prev => Math.max(2, prev - 1))}
                      className="w-12 h-12 bg-[#FF6B6B] hover:bg-[#ff7b7b] text-white border-4 border-black rounded-2xl flex items-center justify-center font-black text-2xl shadow-[2px_2px_0_#2D3436] active:translate-y-0.5 active:shadow-none hover:scale-105 transition-all cursor-pointer"
                    >
                      -
                    </button>
                    <div className="flex-1 text-center select-none">
                      <span className="font-display font-black text-3xl text-[#2D3436]">
                        {pageCount}
                      </span>
                      <span className="text-[10px] font-black text-stone-500 block uppercase tracking-wider leading-none mt-0.5">
                        Pages
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPageCount(prev => Math.min(20, prev + 1))}
                      className="w-12 h-12 bg-[#4ECDC4] hover:bg-[#5de2da] text-white border-4 border-black rounded-2xl flex items-center justify-center font-black text-2xl shadow-[2px_2px_0_#2D3436] active:translate-y-0.5 active:shadow-none hover:scale-105 transition-all cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                  <p className="text-xs text-stone-500 font-semibold leading-normal">
                    Choose from <strong>2 to 20 sheets</strong> to build activity books of any length! We recommend 5-8 for toddlers, and 12-20 for full fantasy adventures.
                  </p>
                </div>

                {/* Submit button with heavy 3D offset */}
                <div className="pt-6">
                  {planError && (
                    <div className="mb-6 p-4 bg-rose-50 border-4 border-rose-400 rounded-2xl flex items-start gap-3">
                      <AlertTriangle className="h-5 w-5 text-rose-500 flex-shrink-0 mt-0.5" />
                      <div>
                        <h4 className="font-black text-rose-800 text-sm uppercase">Planning Canceled</h4>
                        <p className="text-xs text-rose-600 mt-1 font-bold">{planError}</p>
                      </div>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isLoadingPlan}
                    className="w-full py-6 bg-[#FF6B6B] hover:bg-[#ff7b7b] text-white disabled:bg-stone-300 disabled:text-stone-600 border-4 border-black text-xl md:text-2xl font-black rounded-3xl shadow-[0_8px_0_#EE5253] disabled:shadow-none active:translate-y-2 active:shadow-none hover:scale-[1.01] transition-all flex items-center justify-center gap-3 cursor-pointer disabled:cursor-not-allowed uppercase tracking-wider"
                    id="submit-generate-plan"
                  >
                    {isLoadingPlan ? (
                      <>
                        <RotateCw className="h-6 w-6 animate-spin" />
                        <span className="animate-pulse">{loadingMessage}</span>
                      </>
                    ) : (
                      <>
                        <Wand2 className="h-6 w-6 stroke-[2.2]" />
                        <span>Create coloring book! ✨</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* =======================================================
            SCREEN 2: THE COLORING PLAN VIEW & DOWNLOAD STATION
           ======================================================= */}
        {bookPlan && (
          <div className="space-y-8 animate-fade-in w-full">
            {/* Header info bar */}
            <div className="bg-white rounded-3xl p-5 border-4 border-[#2D3436] flex flex-col md:flex-row items-center justify-between gap-4 shadow-md">
              <button
                type="button"
                onClick={() => {
                  if (confirm("Would you like to design a new book? This replaces your current drawings.")) {
                    setBookPlan(null);
                  }
                }}
                className="flex items-center gap-2 text-stone-600 hover:text-black font-black text-sm transition-all uppercase cursor-pointer"
                id="btn-back-to-config"
              >
                <ArrowLeft className="h-5 w-5 stroke-[2.5]" /> Start New Design
              </button>

              <div className="text-center md:text-right">
                <span className="inline-flex items-center gap-1.5 text-xs font-black bg-[#FFEAA7] text-[#2D3436] tracking-wider py-1.5 px-3.5 rounded-full border-2 border-[#2D3436] uppercase">
                  🦖 Customizable Crayon Mode
                </span>
                <p className="text-xs text-stone-500 font-bold mt-1 uppercase">
                  Style: <span className="text-[#FF6B6B] font-black">{bookPlan.stylePreset}</span> •
                  Layout: <span className="text-[#4ECDC4] font-black">{bookPlan.layout}</span>
                </p>
              </div>
            </div>

            {/* Indigo Purple Primary Panel wrapper */}
            <div className="bg-[#A29BFE] rounded-[40px] p-6 md:p-8 border-8 border-[#6C5CE7] shadow-2xl flex flex-col lg:flex-row items-center justify-between gap-6 relative overflow-hidden">
              <div className="absolute right-0 top-0 opacity-10 -translate-y-8 translate-x-8 pointer-events-none">
                <Printer className="h-56 w-56 text-white" />
              </div>

              <div className="space-y-2 text-center lg:text-left text-white relative z-10">
                <span className="inline-flex items-center gap-1 text-[11px] font-black text-[#A29BFE] bg-white py-1 px-3 rounded-full uppercase tracking-wider">
                  🎉 PREVIEW: {bookPlan.childName}'s {bookPlan.stylePreset} Edition
                </span>
                <h3 className="font-display text-2xl md:text-4xl font-black uppercase tracking-tight leading-tight">
                  {bookPlan.bookTitle}
                </h3>
                <p className="text-[#FFF9E6] text-sm md:text-base max-w-xl font-bold">
                  Sketches are generating dynamically. Once all {bookPlan.pages.length} illustrations are complete, click the yellow download button to export your personalized package!
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-4 w-full lg:w-auto relative z-10">
                {/* Progression Bar */}
                <div className="bg-white/10 backdrop-blur-xs border-2 border-white/20 px-5 py-3 rounded-2xl w-full sm:w-auto text-center">
                  <div className="text-xs text-[#FFF9E6] font-black uppercase tracking-wider mb-1">
                    Progress
                  </div>
                  <div className="flex items-center justify-center gap-3">
                    <span className="font-mono text-xl font-black text-white">
                      {completedPagesCount}/{bookPlan.pages.length}
                    </span>
                    <div className="w-16 bg-[#6C5CE7] h-3 rounded-full overflow-hidden border border-white/20">
                      <div
                        className="bg-white h-full transition-all duration-300"
                        style={{ width: `${(completedPagesCount / bookPlan.pages.length) * 100}%` }}
                      ></div>
                    </div>
                  </div>
                </div>

                {/* PDF generation Action with comic 3D offset */}
                <div className="w-full sm:w-auto relative group">
                  <button
                    onClick={handleDownloadPDF}
                    disabled={!isBookComplete || isExportingPDF}
                    className="w-full sm:w-auto bg-[#FF9F43] hover:bg-[#ffa754] text-white disabled:bg-stone-500 disabled:text-stone-300 border-4 border-black py-4 px-8 rounded-2xl font-display font-black text-lg shadow-[0_4px_0_#2D3436] disabled:shadow-none hover:shadow-[0_2px_0_#2D3436] hover:translate-y-0.5 active:translate-y-1 active:shadow-none transition-all flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed uppercase"
                    id="btn-download-pdf"
                  >
                    {isExportingPDF ? (
                      <>
                        <RotateCw className="h-5 w-5 animate-spin" />
                        <span>Exporting PDF...</span>
                      </>
                    ) : (
                      <>
                        <Download className="h-5 w-5 stroke-[2.5]" />
                        <span>Save as PDF</span>
                      </>
                    )}
                  </button>
                  
                  {!isBookComplete && (
                    <div className="absolute top-full left-1/2 -translate-x-1/2 mt-2 w-max bg-stone-950 text-stone-200 text-[10px] font-bold py-1 px-3 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-10 border border-stone-800 shadow-xl">
                      🔒 Wait for all {bookPlan.pages.length} drawings to sketch completely
                    </div>
                  )}
                </div>
              </div>
            </div>

            {exportError && (
              <div className="p-4 bg-rose-50 border-4 border-rose-400 text-rose-800 font-bold rounded-2xl text-xs flex items-center gap-2 shadow-sm">
                <AlertTriangle className="h-4 w-4" /> {exportError}
              </div>
            )}

            {/* Split screen content area */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              
              {/* Sidebar Column: Book Cover Customization Settings */}
              <div className="lg:col-span-4 bg-white rounded-[45px] border-8 border-[#FFEAA7] p-6 space-y-6 shadow-xl relative">
                <div className="space-y-1">
                  <h4 className="font-display text-lg font-black text-[#2D3436] flex items-center gap-2 uppercase">
                    <BookOpen className="text-[#FF9F43] h-5 w-5" /> Cover Page Settings
                  </h4>
                  <p className="text-xs text-stone-500 font-bold">
                    Customize the cartoon layout and greetings.
                  </p>
                </div>

                {/* Cover Title text Override */}
                <div className="space-y-2">
                  <label className="text-xs font-black text-stone-600 uppercase tracking-wide">
                    Cover Page Title Header
                  </label>
                  <input
                    type="text"
                    className="w-full bg-[#F7F9FA] border-2 border-[#2D3436] focus:border-[#4ECDC4] rounded-xl px-4 py-3 font-bold text-[#2D3436] text-sm outline-hidden"
                    value={bookPlan.bookTitle}
                    onChange={(e) => setBookPlan({ ...bookPlan, bookTitle: e.target.value })}
                    maxLength={60}
                  />
                </div>

                {/* Border decorator preset selector */}
                <div className="space-y-2">
                  <label className="text-xs font-black text-stone-600 uppercase tracking-wide block">
                    Border Corner Sprinkles
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(["stars", "bubbles", "forest", "simple"] as const).map((style) => (
                      <button
                        key={style}
                        onClick={() => setCoverSettings({ ...coverSettings, decoratorStyle: style })}
                        className={`py-2 px-3 rounded-xl border-2 text-xs capitalize font-black transition-all cursor-pointer ${
                          coverSettings.decoratorStyle === style
                            ? "border-black bg-[#FFEAA7] text-[#2D3436]"
                            : "border-stone-200 bg-white hover:border-black text-stone-600"
                        }`}
                      >
                        {style === "stars" && "✨ Stars"}
                        {style === "bubbles" && "🫧 Bubbles"}
                        {style === "forest" && "🌲 Trees"}
                        {style === "simple" && "⏹️ Frames"}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Personal Dedication text */}
                <div className="space-y-2">
                  <label className="text-xs font-black text-stone-600 uppercase tracking-wide">
                    Personalized Story Dedication
                  </label>
                  <textarea
                    rows={3}
                    className="w-full bg-[#F7F9FA] border-2 border-[#2D3436] focus:border-[#4ECDC4] rounded-xl px-4 py-3 text-[#2D3436] text-xs font-bold leading-relaxed outline-hidden resize-none"
                    placeholder="E.g. With love from Grandparents..."
                    value={coverSettings.customMessage}
                    onChange={(e) => setCoverSettings({ ...coverSettings, customMessage: e.target.value })}
                    maxLength={200}
                  />
                  <p className="text-[10px] text-stone-500 font-semibold leading-normal">
                    Fits beautifully inside the cover dedications card in clean, simple type.
                  </p>
                </div>

                {/* Cover Preview Rendering Mock */}
                <div className="border-4 border-black bg-white rounded-3xl p-5 flex flex-col items-center justify-between text-center relative overflow-hidden aspect-[3/4] shadow-md">
                  {/* Decorator rendering placeholder */}
                  <div className="absolute inset-2 border-2 border-[#2D3436]/40 rounded-xl pointer-events-none border-dashed flex flex-col justify-between p-3">
                    <div className="flex justify-between text-[#2D3436]/40 font-mono text-[8px] tracking-widest uppercase">
                      <span>{coverSettings.decoratorStyle === "stars" ? "★" : "○"} STYLE</span>
                      <span>★</span>
                    </div>
                    <div className="flex justify-between text-[#2D3436]/40 text-[8px] uppercase">
                      <span>★</span>
                      <span>COLOR ME</span>
                    </div>
                  </div>

                  <div className="space-y-1 mt-4 z-5">
                    <span className="text-[10px] font-black text-[#FF6B6B] uppercase tracking-widest bg-[#FFF9E6] border border-[#2D3436] px-2 py-0.5 rounded-full inline-block">
                      COVER PAGE
                    </span>
                    <h5 className="font-display font-black text-[#2D3436] text-xl leading-none uppercase px-2 break-words mt-2">
                      {bookPlan.bookTitle}
                    </h5>
                  </div>

                  {/* Hollow personalized color field indicator */}
                  <div className="my-auto z-5 w-4/5 py-3 border-4 border-black bg-[#FFF9E6] rounded-2xl px-2 font-display uppercase tracking-widest relative">
                    <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 text-[9px] font-black bg-black text-white rounded-full px-2 py-0.5 whitespace-nowrap">
                      ✏️ COLOR ME IN!
                    </span>
                    <span className="text-white font-black block text-2xl" style={{ WebkitTextStroke: "1.5px #2D3436", textShadow: "2px 2px 0px #F7F9FA" }}>
                      {bookPlan.childName}
                    </span>
                  </div>

                  <div className="z-5 space-y-1 mt-auto mb-3 px-2 max-h-16 overflow-hidden">
                    <p className="text-[8px] text-stone-500 font-bold italic line-clamp-2 leading-tight">
                      {coverSettings.customMessage}
                    </p>
                    <div className="pt-2 border-t border-stone-200 w-12 mx-auto"></div>
                    <span className="text-[8px] font-black text-[#2D3436] tracking-wider uppercase">
                      PRINT & COLOR ADVENTURE
                    </span>
                  </div>
                </div>
              </div>

              {/* Page Illustration Panels: Full list of 5 sheets */}
              <div className="lg:col-span-8 space-y-6">
                <div className="flex items-center justify-between">
                  <h4 className="font-display text-lg font-black text-[#2D3436] flex items-center gap-2 uppercase tracking-wide">
                    <Sparkles className="text-[#FF6B6B] h-5 w-5" /> Sequential Pages ({bookPlan.pages.length} Sheets)
                  </h4>
                  
                  {/* Action to force restart page loops */}
                  {!isBookComplete && !isGeneratingAll && (
                    <button
                      type="button"
                      onClick={() => triggerSequentialGeneration(bookPlan)}
                      className="text-xs bg-[#4ECDC4] text-white font-black py-2 px-4 rounded-xl flex items-center gap-1.5 transition-all border-2 border-black shadow-[2px_2px_0_#2D3436] active:translate-y-0.5 active:shadow-none cursor-pointer"
                    >
                      <RefreshCw className="h-3.5 w-3.5" /> RE-START SKETCHES
                    </button>
                  )}
                </div>

                <div className="space-y-6">
                  {bookPlan.pages.map((page, idx) => (
                    <div
                      key={page.pageNumber}
                      className="bg-white rounded-3xl border-4 border-[#2D3436] overflow-hidden shadow-md hover:shadow-lg transition-transform duration-300 flex flex-col md:flex-row h-auto"
                    >
                      {/* Image Preview Box with relative aspect layout */}
                      <div className="w-full md:w-56 bg-[#F7F9FA] border-b-4 md:border-b-0 md:border-r-4 border-[#2D3436] flex-shrink-0 flex items-center justify-center p-4 relative group">
                        <div className={`w-full max-w-44 border-4 border-black bg-white shadow-md rounded-xl overflow-hidden relative ${
                          bookPlan.layout === "3:4" ? "aspect-[3/4]" : bookPlan.layout === "4:3" ? "aspect-[4/3]" : "aspect-square"
                        }`}>
                          
                          {/* 1. Loading active state spinner overlay */}
                          {page.status === "generating" && (
                            <div className="absolute inset-0 bg-black/60 backdrop-blur-[1px] z-10 flex flex-col items-center justify-center text-center p-2 text-white">
                              <RotateCw className="h-7 w-7 animate-spin text-white mb-2 stroke-[2.5]" />
                              <span className="text-[10px] font-black tracking-widest uppercase animate-pulse">
                                Sketching...
                              </span>
                            </div>
                          )}

                          {/* 2. Success state rendering */}
                          {page.status === "success" && page.generatedImageUrl ? (
                            <>
                              <img
                                src={page.generatedImageUrl}
                                alt={page.title}
                                className="w-full h-full object-contain pointer-events-none select-none p-1"
                                referrerPolicy="no-referrer"
                              />
                              <div className="absolute inset-0 bg-black/70 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setActiveZoomPage(page)}
                                  className="p-2.5 bg-white border-2 border-black rounded-full hover:scale-110 transition-transform shadow-lg text-[#2D3436] cursor-pointer"
                                  title="Zoom drawing"
                                >
                                  <Eye className="h-4.5 w-4.5 stroke-[2.5]" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRegenerateSinglePage(idx)}
                                  className="p-2.5 bg-[#FF6B6B] border-2 border-black rounded-full hover:scale-110 transition-transform shadow-lg text-white cursor-pointer"
                                  title="Re-sketch this drawing (re-roll)"
                                >
                                  <RotateCw className="h-4.5 w-4.5 stroke-[2.5]" />
                                </button>
                              </div>
                            </>
                          ) : null}

                          {/* 3. Idle / Standby state */}
                          {page.status === "idle" && (
                            <div className="absolute inset-0 bg-stone-50 flex flex-col items-center justify-center text-center p-3 text-stone-400">
                              <Wand2 className="h-8 w-8 stroke-[1.5] mb-2 text-[#FFEAA7] animate-pulse" />
                              <span className="text-[9px] uppercase font-black tracking-wider text-stone-500">
                                Idle standby
                              </span>
                            </div>
                          )}

                          {/* 4. Error State representation */}
                          {page.status === "error" && (
                            <div className="absolute inset-0 bg-rose-50 flex flex-col items-center justify-center text-center p-3 text-rose-600">
                              <AlertTriangle className="h-6 w-6 mb-1 text-rose-500" />
                              <span className="text-[9px] font-black uppercase tracking-wider block mb-1">
                                Sketch Failure
                              </span>
                              <button
                                type="button"
                                onClick={() => handleRegenerateSinglePage(idx)}
                                className="text-[10px] bg-rose-500 hover:bg-rose-600 text-white font-black py-1 px-2.5 border-2 border-black rounded-lg flex items-center gap-1 transition-all shadow-xs"
                              >
                                <RefreshCw className="h-2.5 w-2.5" /> Retry
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Page label floating indicator */}
                        <div className="absolute bottom-4 left-4 text-[10px] font-black bg-black text-white py-1 px-3.5 rounded-full uppercase tracking-wider shadow-xs border border-white/20">
                          Page {page.pageNumber}
                        </div>
                      </div>

                      {/* Content Details Block */}
                      <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                        <div className="space-y-2">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <h5 className="font-display font-black text-[#2D3436] text-lg sm:text-xl uppercase">
                              {idx + 1}. {page.title}
                            </h5>
                            
                            {page.status === "success" && (
                              <span className="inline-flex items-center gap-1 bg-[#4ECDC4]/10 text-[#2C8B82] py-0.5 px-3 rounded-full text-xs font-black border-2 border-[#4ECDC4]/20 uppercase">
                                <CheckCircle2 className="h-3 w-3 text-[#2C8B82]" /> Sketched
                              </span>
                            )}
                            {page.status === "generating" && (
                              <span className="inline-flex items-center gap-1 bg-[#FF9F43]/10 text-[#C16B19] py-0.5 px-3 rounded-full text-xs font-black border-2 border-[#FF9F43]/20 uppercase">
                                <RotateCw className="h-3 w-3 animate-spin text-[#C16B19]" /> Sketching...
                              </span>
                            )}
                          </div>
                          
                          <p className="text-xs text-stone-600 font-bold leading-relaxed">
                            {page.visualDescription}
                          </p>
                        </div>

                        {/* Prompt zone with light yellow background and black boundaries */}
                        <div className="bg-[#FFF9E6] rounded-2xl p-4 border-2 border-black space-y-2">
                          <div className="flex items-center gap-1 text-[10px] font-black text-[#2D3436] uppercase tracking-widest">
                            <Info className="h-3 w-3 text-brand-500" /> Line Art Generation Prompt
                          </div>
                          
                          <p className="text-stone-700 font-mono text-[10px] leading-relaxed select-text font-bold">
                            {page.imagePrompt}
                          </p>
                        </div>

                        {/* Card level Actions */}
                        {page.status === "success" && (
                          <div className="flex items-center justify-end gap-3 pt-2">
                            <button
                              type="button"
                              onClick={() => setActiveZoomPage(page)}
                              className="text-stone-600 hover:text-black text-xs font-black uppercase tracking-wide flex items-center gap-1 cursor-pointer py-1 px-3.5 hover:bg-stone-150 rounded-lg transition-all"
                            >
                              <Eye className="h-3.5 w-3.5" /> View Fullscreen
                            </button>
                            
                            <button
                              type="button"
                              onClick={() => handleRegenerateSinglePage(idx)}
                              className="text-[#FF6B6B] hover:text-[#EE5253] text-xs font-black uppercase tracking-wide flex items-center gap-1 cursor-pointer py-1 px-3.5 hover:bg-rose-50 rounded-lg transition-all"
                              id={`re-roll-btn-${idx}`}
                            >
                              <RotateCw className="h-3.5 w-3.5" /> Re-roll (New Sketch)
                            </button>
                          </div>
                        )}

                        {page.status === "error" && page.errorMessage && (
                          <div className="p-3 bg-rose-50 border-2 border-rose-200 text-rose-700 rounded-xl text-xs font-bold leading-relaxed">
                            <span className="font-black block uppercase">Diagnostic Details:</span>
                            {page.errorMessage}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

            </div>
          </div>
        )}
      </main>

      {/* FOOTER */}
      <footer className="bg-white border-t-8 border-[#2D3436] py-10 px-4 text-center text-xs text-stone-500 mt-12 space-y-2">
        <p className="font-black uppercase tracking-wider">
          Created with ❤️ via CrayonCraft and Google Gemini 3.5 & 2.5
        </p>
        <p className="font-mono text-[10px] tracking-widest text-[#2D3436]/40 uppercase">
          STENCIL VERSION 10.1 • PERSISTENT DUPLEX • PORT 3000
        </p>
      </footer>

      {/* =======================================================
          MODAL LIGHTBOX: DETAILED DRAWING FULLSCREEN PREVIEW
         ======================================================= */}
      {activeZoomPage && (
        <div
          className="fixed inset-0 bg-black/80 z-50 p-4 md:p-8 flex items-center justify-center backdrop-blur-sm"
          onClick={() => setActiveZoomPage(null)}
        >
          <div
            className="bg-white rounded-[40px] overflow-hidden max-w-2xl w-full border-8 border-[#FFEAA7] shadow-2xl p-5 md:p-8 space-y-6 animate-scale-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b-2 border-stone-200">
              <div>
                <span className="text-[10px] font-black bg-[#FF9F43] text-white py-1 px-3 rounded-full uppercase tracking-wider mb-1.5 inline-block">
                  Page {activeZoomPage.pageNumber} Illustration
                </span>
                <h4 className="font-display font-black text-[#2D3436] text-xl uppercase leading-tight">
                  {activeZoomPage.title}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setActiveZoomPage(null)}
                className="text-stone-500 hover:text-black text-sm font-black font-mono h-9 w-9 rounded-full bg-stone-100 hover:bg-stone-250 transition-all flex items-center justify-center cursor-pointer border-2 border-black"
              >
                ✕
              </button>
            </div>

            <div className="flex items-center justify-center bg-[#F7F9FA] border-4 border-black p-4 rounded-3xl relative aspect-[3/4] max-h-120 overflow-hidden shadow-xs">
              {activeZoomPage.generatedImageUrl && (
                <img
                  src={activeZoomPage.generatedImageUrl}
                  alt={activeZoomPage.title}
                  className="w-full h-full object-contain pointer-events-none select-none max-h-110"
                  referrerPolicy="no-referrer"
                />
              )}
            </div>

            <p className="text-xs text-stone-650 leading-relaxed font-bold text-center">
              "{activeZoomPage.visualDescription}"
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

