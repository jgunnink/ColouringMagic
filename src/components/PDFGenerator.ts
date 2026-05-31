import { jsPDF } from "jspdf";
import { BookPlan } from "../types";

export interface CoverSettings {
  decoratorStyle: "stars" | "bubbles" | "forest" | "simple";
  customMessage: string;
}

/**
 * Helper to convert any image URL/Base64 to a solid white background PNG data url.
 * This is crucial for fixing the "wrong PNG signature" error when loading base64 SVGs into jsPDF's doc.addImage.
 */
function convertImageToPng(url: string): Promise<string> {
  return new Promise((resolve) => {
    if (!url) {
      resolve("");
      return;
    }
    // If it is already a heavy PNG data url with solid white bg, keep it
    if (url.startsWith("data:image/png;base64,")) {
      resolve(url);
      return;
    }

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(url);
          return;
        }

        // Use high-contrast width/height for printable fidelity
        const targetWidth = img.naturalWidth || 1200;
        const targetHeight = img.naturalHeight || 900;
        
        canvas.width = targetWidth;
        canvas.height = targetHeight;

        // Fill background with solid white (crucial for printing and transparent SVGs)
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, targetWidth, targetHeight);

        // Draw the vector/drawn image gracefully
        ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

        // Export as standard PNG
        resolve(canvas.toDataURL("image/png"));
      } catch (err) {
        console.warn("[PDF Generator fallback] Failed to convert image to PNG on canvas:", err);
        resolve(url);
      }
    };
    img.onerror = () => {
      resolve(url);
    };
    img.src = url;
  });
}

/**
 * Generates and downloads the PDF for the coloring book.
 */
export function generateColoringBookPDF(
  plan: BookPlan,
  coverSettings: CoverSettings
): Promise<void> {
  return new Promise((resolve, reject) => {
    try {
      const { childName, bookTitle, theme, layout, pages } = plan;
      const { decoratorStyle, customMessage } = coverSettings;

      // Ensure all images are converted to valid PNGs with solid white background before compilation begins
      const imagePromises = pages.map(page => {
        if (page.generatedImageUrl) {
          return convertImageToPng(page.generatedImageUrl);
        }
        return Promise.resolve("");
      });

      Promise.all(imagePromises).then((convertedUrls) => {
        // Determine PDF Orientation based on Layout Preset
        // 3:4 or 1:1 is best in Portrait ("p"). 4:3 is best in Landscape ("l").
        const isLandscape = layout === "4:3";
        const orientation = isLandscape ? "l" : "p";

        // Instantiating jsPDF with standard Letter paper (215.9 x 279.4 mm)
        const doc = new jsPDF({
          orientation,
          unit: "mm",
          format: "letter",
        });

        const pageWidth = doc.internal.pageSize.getWidth();
        const pageHeight = doc.internal.pageSize.getHeight();

        // ==========================================
        // PAGE 1: COVER PAGE
        // ==========================================
        drawCoverPage(doc, plan, coverSettings, pageWidth, pageHeight);

        // ==========================================
        // PAGES 2-6: COLORING PAGES
        // ==========================================
        pages.forEach((page, idx) => {
          // Add a new page for each coloring sheet
          doc.addPage();

          // 1. Draw border frame
          doc.setLineWidth(1.0);
          doc.setDrawColor(40, 40, 40);
          doc.rect(10, 10, pageWidth - 20, pageHeight - 20);

          // Subtle thin inner companion border
          doc.setLineWidth(0.3);
          doc.rect(12, 12, pageWidth - 24, pageHeight - 24);

          // 2. Add Page Headers
          doc.setTextColor(50, 50, 50);
          doc.setFont("Helvetica", "bold");
          doc.setFontSize(14);
          
          // Centered Subtitle / Title
          const topHeaderY = 22;
          const pageHeaderTitle = `${idx + 1}. ${page.title}`;
          doc.text(pageHeaderTitle.toUpperCase(), pageWidth / 2, topHeaderY, { align: "center" });

          // 3. Draw the main line art image matching aspect ratio safely
          const convertedUrl = convertedUrls[idx];
          if (convertedUrl) {
            // Calculate max printing boundaries
            // Top limit is 28mm (below header), bottom limit is pageHeight - 20mm (above footer)
            const maxW = pageWidth - 36; // margins on left & right
            const maxH = pageHeight - 50; // top header, bottom footer margins
            
            let imgW = maxW;
            let imgH = maxW;

            if (layout === "1:1") {
              const side = Math.min(maxW, maxH);
              imgW = side;
              imgH = side;
            } else if (layout === "3:4") {
              // width / height = 3 / 4 => height = width * 4 / 3
              imgW = Math.min(maxW, maxH * (3 / 4));
              imgH = imgW * (4 / 3);
            } else if (layout === "4:3") {
              // width / height = 4 / 3 => height = width * 3 / 4
              imgW = Math.min(maxW, maxH * (4 / 3));
              imgH = imgW * (3 / 4);
            }

            const imgX = (pageWidth - imgW) / 2;
            const imgY = 28 + (maxH - imgH) / 2; // vertically centered in the safe zone

            // Draw an elegant thin border frame around the image
            doc.setDrawColor(200, 200, 200);
            doc.setLineWidth(0.5);
            doc.rect(imgX - 1, imgY - 1, imgW + 2, imgH + 2);

            doc.addImage(convertedUrl, "PNG", imgX, imgY, imgW, imgH);
          } else {
            // Draw a fallback box in case image is missing
            const rectW = 100;
            const rectH = 100;
            const rectX = (pageWidth - rectW) / 2;
            const rectY = (pageHeight - rectH) / 2;
            doc.setDrawColor(180, 180, 180);
            doc.rect(rectX, rectY, rectW, rectH);
            doc.setFont("Helvetica", "normal");
            doc.setFontSize(12);
            doc.text("[Image Not Available]", pageWidth / 2, pageHeight / 2, { align: "center" });
          }

          // 4. Add Playful Footer with personalized message
          doc.setFont("Helvetica", "normal");
          doc.setFontSize(10);
          doc.setTextColor(110, 110, 110);
          
          const footerY = pageHeight - 16;
          doc.text(`Designed for ${childName}  •  Coloring Book Page ${idx + 1} of ${pages.length}`, pageWidth / 2, footerY, { align: "center" });
          
          doc.setFontSize(8);
          doc.text("Created with Coloring Book Generator", pageWidth / 2, footerY + 5, { align: "center" });
        });

        // Saving the built PDF file
        const sanitizedName = childName.replace(/[^a-z0-9]/gi, "_").toLowerCase();
        doc.save(`${sanitizedName}_coloring_book.pdf`);
        resolve();
      }).catch(reject);
    } catch (err) {
      reject(err);
    }
  });
}

function drawCoverPage(
  doc: jsPDF,
  plan: BookPlan,
  coverSettings: CoverSettings,
  pageWidth: number,
  pageHeight: number
) {
  const { childName, bookTitle, theme } = plan;
  const { decoratorStyle, customMessage } = coverSettings;

  // 1. Draw Thick Playful Outer Border
  doc.setLineWidth(1.6);
  doc.setDrawColor(40, 40, 40);
  doc.rect(8, 8, pageWidth - 16, pageHeight - 16);

  // Companion inner border
  doc.setLineWidth(0.6);
  doc.rect(11, 11, pageWidth - 22, pageHeight - 22);

  // 2. Draw Decorative Theme Assets directly via PDF lines & shapes!
  drawDecorators(doc, decoratorStyle, pageWidth, pageHeight);

  // 3. Cover Playful Title Header
  doc.setTextColor(30, 30, 30);
  doc.setFont("Helvetica", "bold");
  doc.setFontSize(18);
  doc.text("THE AMAZING", pageWidth / 2, 42, { align: "center" });

  doc.setFontSize(32);
  // Break title if it is too long to prevent overflowing margins
  const splittedTitle = doc.splitTextToSize(bookTitle.toUpperCase(), pageWidth - 40);
  doc.text(splittedTitle, pageWidth / 2, 58, { align: "center" });

  // 4. BIG HIGHLIGHTED NAME BOX (COLOR-IN NAME ZONE!)
  // Draw an adorable large cardboard label card for the name
  const cardW = pageWidth - 50;
  const cardH = 34;
  const cardX = (pageWidth - cardW) / 2;
  const cardY = 110;

  // Rounded Card border
  doc.setDrawColor(40, 40, 40);
  doc.setLineWidth(1.2);
  doc.rect(cardX, cardY, cardW, cardH, "S");
  
  // Inner dash sketch boundaries
  doc.setLineDashPattern([2, 2], 0);
  doc.rect(cardX + 2, cardY + 2, cardW - 4, cardH - 4, "S");
  doc.setLineDashPattern([], 0); // Reset dash

  // Draw hollow outline characters for the Child's Name!
  // This turns the cover itself into an immersive custom colouring element!
  doc.setTextColor(20, 20, 20);
  
  // Choose proportional font size for the personalized name
  let nameSize = 36;
  if (childName.length > 8) nameSize = 28;
  if (childName.length > 12) nameSize = 20;

  doc.setFont("Helvetica", "bold");
  doc.setFontSize(nameSize);
  
  // In jsPDF, using renderingMode: "stroke" draws outline text!
  // Using TypeScript cast if jsPDF's types don't expose renderingMode property directly
  const textOptions: any = {
    align: "center",
    renderingMode: "stroke",
  };
  doc.text(childName.toUpperCase(), pageWidth / 2, cardY + (cardH / 2) + 4, textOptions);

  // Draw arrow labels pointing to the name
  doc.setFont("Helvetica", "italic");
  doc.setFontSize(9);
  doc.text("« COLOR IN YOUR NAME! »", pageWidth / 2, cardY + cardH + 7, { align: "center" });

  // 5. Custom Subtitle message
  doc.setFont("Helvetica", "bold");
  doc.setFontSize(14);
  doc.setTextColor(50, 50, 50);
  doc.text("MY CUSTOM COLORING BOOK", pageWidth / 2, cardY - 14, { align: "center" });

  // Custom User Dedication / Message at the bottom
  if (customMessage) {
    doc.setFont("Helvetica", "normal");
    doc.setFontSize(11);
    doc.setTextColor(80, 80, 80);
    const splittedMessage = doc.splitTextToSize(customMessage, pageWidth - 60);
    doc.text(splittedMessage, pageWidth / 2, pageHeight - 52, { align: "center" });
  }

  // 6. Signature Footnote
  doc.setDrawColor(180, 180, 180);
  doc.setLineWidth(0.4);
  doc.line(pageWidth / 2 - 30, pageHeight - 22, pageWidth / 2 + 30, pageHeight - 22);

  doc.setFont("Helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(120, 120, 120);
  doc.text("PRINT & COLOR ADVENTURE", pageWidth / 2, pageHeight - 16, { align: "center" });
}

function drawDecorators(doc: jsPDF, style: "stars" | "bubbles" | "forest" | "simple", w: number, h: number) {
  doc.setDrawColor(200, 200, 200);
  doc.setLineWidth(0.4);

  if (style === "stars") {
    // Top-Left corner stars
    drawStar(doc, 25, 25, 4);
    drawStar(doc, 45, 18, 2);
    drawStar(doc, 20, 48, 2);

    // Top-Right corner stars
    drawStar(doc, w - 25, 25, 4);
    drawStar(doc, w - 45, 18, 2);
    drawStar(doc, w - 20, 48, 2);

    // Mid area stars
    drawStar(doc, w - 24, 90, 3);
    drawStar(doc, 24, h - 94, 3);

    // Bottom area stars
    drawStar(doc, 32, h - 35, 3);
    drawStar(doc, w - 32, h - 35, 3);
    drawStar(doc, 50, h - 25, 1.5);
    drawStar(doc, w - 50, h - 25, 1.5);
  } else if (style === "bubbles") {
    // Generate lovely round bubbles/circles
    const rawBubbles = [
      { x: 20, y: 22, r: 6 }, { x: 34, y: 28, r: 3 }, { x: 18, y: 40, r: 2 },
      { x: w - 20, y: 22, r: 6 }, { x: w - 34, y: 28, r: 3 }, { x: w - 18, y: 40, r: 2 },
      { x: 22, y: h - 32, r: 5 }, { x: 30, y: h - 24, r: 2 },
      { x: w - 22, y: h - 32, r: 5 }, { x: w - 30, y: h - 24, r: 2 }
    ];
    rawBubbles.forEach(b => {
      doc.circle(b.x, b.y, b.r, "S");
    });
  } else if (style === "forest") {
    // Sketchy triangles that look like trees
    const drawTree = (x: number, y: number, sz: number) => {
      doc.triangle(x, y - sz, x - sz/1.5, y, x + sz/1.5, y, "S");
      doc.triangle(x, y - sz*1.4, x - sz/2, y-sz/2, x + sz/2, y-sz/2, "S");
    };
    drawTree(22, 35, 10);
    drawTree(w - 22, 35, 10);
    drawTree(22, h - 45, 12);
    drawTree(w - 22, h - 45, 12);
  } else {
    // Minimalist layout with simple decorative line dividers
    doc.line(16, 16, 32, 16);
    doc.line(16, 16, 16, 32);

    doc.line(w - 16, 16, w - 32, 16);
    doc.line(w - 16, 16, w - 16, 32);

    doc.line(16, h - 16, 32, h - 16);
    doc.line(16, h - 16, 16, h - 32);

    doc.line(w - 16, h - 16, w - 32, h - 16);
    doc.line(w - 16, h - 16, w - 16, h - 32);
  }
}

function drawStar(doc: jsPDF, cx: number, cy: number, r: number) {
  const points = 5;
  const outerRadius = r;
  const innerRadius = r / 2;
  const coords: Array<[number, number]> = [];

  for (let i = 0; i < points * 2; i++) {
    const radius = i % 2 === 0 ? outerRadius : innerRadius;
    const angle = (Math.PI * i) / points - Math.PI / 2;
    coords.push([
      cx + Math.cos(angle) * radius,
      cy + Math.sin(angle) * radius
    ]);
  }

  // Draw path with triangle subdivisions or direct polygons
  for (let i = 0; i < coords.length; i++) {
    const nextIdx = (i + 1) % coords.length;
    doc.line(coords[i][0], coords[i][1], coords[nextIdx][0], coords[nextIdx][1]);
  }
}
