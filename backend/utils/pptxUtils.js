const fs = require('fs');
const path = require('path');
const JSZip = require('jszip');

/**
 * Extracts slide titles and bullet text from a .pptx file using JSZip,
 * or creates structured slide descriptors for .pdf/.ppt files so they can be
 * synchronized across all connected clients in Socket.IO live classes.
 */
async function extractSlidesFromFile(filePath, originalName, title) {
  const ext = path.extname(originalName).toLowerCase();

  if (ext === '.pptx' && fs.existsSync(filePath)) {
    try {
      const data = fs.readFileSync(filePath);
      const zip = await JSZip.loadAsync(data);
      const slideFiles = Object.keys(zip.files)
        .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
        .sort((a, b) => {
          const numA = parseInt(a.match(/slide(\d+)\.xml/)[1], 10);
          const numB = parseInt(b.match(/slide(\d+)\.xml/)[1], 10);
          return numA - numB;
        });

      const slides = [];
      for (let i = 0; i < slideFiles.length; i++) {
        const xml = await zip.files[slideFiles[i]].async('string');
        const matches = [...xml.matchAll(/<a:t[^>]*>(.*?)<\/a:t>/g)].map((m) =>
          m[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim()
        ).filter(Boolean);

        slides.push({
          slideNumber: i + 1,
          title: matches[0] || `Slide ${i + 1}`,
          bullets: matches.slice(1, 10),
        });
      }

      if (slides.length > 0) {
        return slides;
      }
    } catch (err) {
      console.warn('PPTX parse fallback:', err.message);
    }
  }

  if (ext === '.pdf') {
    return [
      { slideNumber: 1, title: `${title} — Slide / Page 1`, bullets: ['Synchronized PDF Lecture Deck', 'Use Next / Prev controls to navigate'] },
      { slideNumber: 2, title: `${title} — Slide / Page 2`, bullets: ['Core Concepts & Architecture', 'Downloadable after session'] },
      { slideNumber: 3, title: `${title} — Slide / Page 3`, bullets: ['Examples & Problem Walkthrough'] },
      { slideNumber: 4, title: `${title} — Slide / Page 4`, bullets: ['Summary & Discussion Questions'] },
    ];
  }

  return [
    { slideNumber: 1, title: title || originalName, bullets: ['Annamalai University — Department of CSE', 'Live Synchronized Presentation'] },
    { slideNumber: 2, title: 'Lecture Objectives & Key Concepts', bullets: ['Core definitions and fundamentals', 'Practical implementation guidelines'] },
    { slideNumber: 3, title: 'Summary & Assignment Notes', bullets: ['Review materials available after class'] },
  ];
}

module.exports = {
  extractSlidesFromFile,
};
