import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { buildContentModel, projectRoot } from "./lib/content-model.mjs";
import { availableVariantWidths, buildResponsiveImages, variantUrl, stripPublishedJpegs } from "./lib/image-pipeline.mjs";
import { worldMapAspect, worldMapFrame, worldMapX, worldMapY } from "./lib/world-map.mjs";

const outputRoot = path.join(projectRoot, "_site");
const skipImageBuild = process.env.SKIP_IMAGE_BUILD === "1";
const content = await buildContentModel();
const photoById = new Map(content.photos.map((photo) => [photo.id, photo]));
const placeById = new Map(content.places.map((place) => [place.id, place]));
const seriesById = new Map(content.series.map((series) => [series.id, series]));
const site = content.site;
const worldDotsSource = await fs.readFile(path.join(projectRoot, "assets/world-dots.json"));
const worldDotsVersion = createHash("sha256").update(worldDotsSource).digest("hex").slice(0, 12);
if (JSON.stringify(JSON.parse(worldDotsSource).frame) !== JSON.stringify(worldMapFrame)) {
  throw new Error("assets/world-dots.json was made with a different map frame; run npm run map:dots");
}

if (path.basename(outputRoot) !== "_site" || path.dirname(outputRoot) !== projectRoot) {
  throw new Error(`Refusing to clean unexpected output path: ${outputRoot}`);
}

await fs.rm(outputRoot, { recursive: true, force: true });
await fs.mkdir(outputRoot, { recursive: true });
await fs.cp(path.join(projectRoot, "assets"), path.join(outputRoot, "assets"), { recursive: true });
for (const file of ["styles.css", "favicon.ico", "manifest.webmanifest"]) {
  await fs.copyFile(path.join(projectRoot, file), path.join(outputRoot, file));
}

const imageBuild = await buildResponsiveImages(content, projectRoot, outputRoot, { skip: skipImageBuild });
// Only the published copies change; the originals in assets/ keep their metadata.
await stripPublishedJpegs(path.join(outputRoot, "assets"));

const labels = {
  zh: {
    skip: "跳到主要内容",
    work: "作品",
    places: "地图",
    stories: "故事",
    about: "关于",
    rights: "版权",
    series: "系列",
    index: "全部作品",
    selected: "精选",
    viewAll: "查看全部作品",
    photographedPlaces: "拍摄地点",
    photos: "张照片",
    story: "故事",
    contact: "联系",
    email: "邮箱",
    wechat: "微信",
    imageRights: "图片使用与授权",
    previous: "上一张",
    next: "下一张",
    close: "关闭",
    archive: "摄影档案",
    allSeries: "全部系列",
    allPlaces: "全部地点",
    allStories: "全部故事",
    commissions: "委托拍摄",
    commissionsNav: "委托",
    overview: "概览",
    portraits: "人像",
    commercial: "商业",
    socials: "社交平台",
    personalWork: "个人作品",
    openArchive: "进入摄影档案",
    process: "拍摄与交付",
    terms: "报价与授权",
    commissionTypes: "委托类型",
    example: "示例",
    photo: "照片",
    viewSet: "查看这组照片",
    viewCase: "查看案例",
    howItWorks: "合作流程",
    place: "地点",
    year: "年份",
    previousCase: "上一个",
    nextCase: "下一个",
    moreCases: "更多案例",
    allPortraits: "全部人像",
    allCommercial: "全部商业案例",
    previousSeries: "上一个系列",
    nextSeries: "下一个系列",
    moreSeries: "更多系列",
    photoPosition: (current, total) => `第 ${current} 张，共 ${total} 张`
  },
  en: {
    skip: "Skip to main content",
    work: "Works",
    places: "Map",
    stories: "Stories",
    about: "About",
    rights: "Rights",
    series: "Series",
    index: "All work",
    selected: "Selected",
    viewAll: "View all work",
    photographedPlaces: "Photographed places",
    photos: "photos",
    story: "Story",
    contact: "Contact",
    email: "Email",
    wechat: "WeChat",
    imageRights: "Image usage and licensing",
    previous: "Previous",
    next: "Next",
    close: "Close",
    archive: "Photography archive",
    allSeries: "All series",
    allPlaces: "All places",
    allStories: "All stories",
    commissions: "Commissions",
    commissionsNav: "Commissions",
    overview: "Overview",
    portraits: "Portraits",
    commercial: "Commercial",
    socials: "Social",
    personalWork: "Personal work",
    openArchive: "Open the archive",
    process: "Shoot and delivery",
    terms: "Quotes and licensing",
    commissionTypes: "Kinds of commission",
    example: "Example",
    photo: "Photo",
    viewSet: "See the full set",
    viewCase: "View the case",
    howItWorks: "How it works",
    place: "Place",
    year: "Year",
    previousCase: "Previous",
    nextCase: "Next",
    moreCases: "More cases",
    allPortraits: "All portraits",
    allCommercial: "All commercial work",
    previousSeries: "Previous series",
    nextSeries: "Next series",
    moreSeries: "More series",
    photoPosition: (current, total) => `Photo ${current} of ${total}`
  }
};

function esc(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function text(value, locale) {
  return value?.[locale] || value?.zh || value?.en || "";
}

function photoPlaces(photo) {
  return photo.places.map((id) => placeById.get(id)).filter(Boolean);
}

function photoPlaceNames(photo, locale) {
  return photoPlaces(photo).map((place) => text(place.name, locale)).join(", ");
}

function photoAccessibleText(photo, locale) {
  return [text(photo.title, locale), photoPlaceNames(photo, locale), photo.year]
    .filter(Boolean)
    .join(locale === "zh" ? "，" : ", ");
}

function photoDescription(photo, locale) {
  const written = photo.writtenCaption?.[locale];
  if (written) return written;
  const title = text(photo.title, locale);
  const placeNames = photoPlaceNames(photo, locale);
  if (locale === "zh") {
    if (placeNames && photo.year) return `${title}。${photo.year} 年拍摄于${placeNames}。`;
    if (placeNames) return `${title}。拍摄于${placeNames}。`;
    if (photo.year) return `${title}。拍摄于 ${photo.year} 年。`;
  } else {
    if (placeNames && photo.year) return `${title}, photographed in ${placeNames} in ${photo.year}.`;
    if (placeNames) return `${title}, photographed in ${placeNames}.`;
    if (photo.year) return `${title}, photographed in ${photo.year}.`;
  }
  return text(photo.description, locale) || title;
}

function imageDimensions(image) {
  if (!image) return null;
  const photo = content.photos.find((entry) => entry.source === image);
  if (photo?.width && photo?.height) return { width: photo.width, height: photo.height };
  const story = content.stories.find((entry) => entry.coverPhoto === image);
  if (story?.width && story?.height) return { width: story.width, height: story.height };
  const frame = content.commissions.images.find((entry) => entry.source === image);
  if (frame) return { width: frame.width, height: frame.height };
  return null;
}

function localePrefix(locale) {
  return locale === "en" ? "/en" : "";
}

function route(locale, type, slug) {
  const prefix = localePrefix(locale);
  const base = {
    home: "",
    work: "/work",
    series: "/series",
    places: "/places",
    stories: "/stories",
    about: "/about",
    rights: "/rights",
    commissions: "/commissions"
  }[type];
  if (base === undefined) throw new Error(`Unknown route type: ${type}`);
  return `${prefix}${base}${slug ? `/${slug}` : ""}` || "/";
}

function outputFile(urlPath) {
  if (urlPath === "/") return path.join(outputRoot, "index.html");
  return path.join(outputRoot, `${urlPath.replace(/^\//, "")}.html`);
}

async function writeRoute(urlPath, html) {
  const destination = outputFile(urlPath);
  await fs.mkdir(path.dirname(destination), { recursive: true });
  await fs.writeFile(destination, html);
}

function absolute(urlPath) {
  return `${site.origin}${urlPath === "/" ? "/" : urlPath}`;
}

function equivalentPath(locale, type, slug) {
  return route(locale === "zh" ? "en" : "zh", type, slug);
}

function headMarkup({ locale, type, slug, title, description, image, imageAlt, ogType = "website", jsonLd = [], headExtra = "", robots = "index, follow, max-image-preview:large" }) {
  const canonicalPath = route(locale, type, slug);
  const zhPath = route("zh", type, slug);
  const enPath = route("en", type, slug);
  const imageUrl = image ? absolute(image) : absolute("/assets/home/home-landscape.jpg");
  const dimensions = imageDimensions(image);
  const jsonScripts = jsonLd.map((entry) => {
    const serialized = JSON.stringify(entry).replaceAll("</script", "<\\/script");
    return `    <script type="application/ld+json">${serialized}</script>`;
  }).join("\n");
  return `
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${esc(title)}</title>
    <meta name="description" content="${esc(description)}">
    <meta name="robots" content="${robots}">
    <meta name="theme-color" content="#fafafa">
    <link rel="canonical" href="${absolute(canonicalPath)}">
    <link rel="alternate" hreflang="zh-CN" href="${absolute(zhPath)}">
    <link rel="alternate" hreflang="en" href="${absolute(enPath)}">
    <link rel="alternate" hreflang="x-default" href="${absolute(zhPath)}">
    <meta property="og:type" content="${ogType}">
    <meta property="og:site_name" content="Yinyu Zhu Photography">
    <meta property="og:locale" content="${locale === "zh" ? "zh_CN" : "en_US"}">
    <meta property="og:title" content="${esc(title)}">
    <meta property="og:description" content="${esc(description)}">
    <meta property="og:url" content="${absolute(canonicalPath)}">
    <meta property="og:image" content="${imageUrl}">
    <meta property="og:image:alt" content="${esc(imageAlt || "Yinyu Zhu Photography")}">
${dimensions ? `    <meta property="og:image:width" content="${dimensions.width}">
    <meta property="og:image:height" content="${dimensions.height}">` : ""}
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${esc(title)}">
    <meta name="twitter:description" content="${esc(description)}">
    <meta name="twitter:image" content="${imageUrl}">
    <meta name="twitter:image:alt" content="${esc(imageAlt || "Yinyu Zhu Photography")}">
    <link rel="icon" href="/favicon.ico" sizes="any">
    <link rel="icon" href="/assets/icons/favicon-32.png" type="image/png" sizes="32x32">
    <link rel="apple-touch-icon" href="/assets/icons/apple-touch-icon.png">
    <link rel="manifest" href="/manifest.webmanifest">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&amp;family=Noto+Sans+SC:wght@400;500;600;700&amp;display=swap" media="print" onload="this.media='all'">
    <noscript><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&amp;family=Noto+Sans+SC:wght@400;500;600;700&amp;display=swap"></noscript>
    <link rel="stylesheet" href="/styles.css?v=archive-v2">
${headExtra}${jsonScripts}`;
}

function headerMarkup(locale, currentType, equivalentHref) {
  const l = labels[locale];
  const prefix = localePrefix(locale);
  const activeNavType = currentType === "series" ? "work" : currentType;
  const navItems = [
    ["work", l.work, `${prefix}/work`],
    ["places", l.places, `${prefix}/places`],
    ["stories", l.stories, `${prefix}/stories`],
    ["commissions", l.commissionsNav, `${prefix}/commissions`],
    ["about", l.about, `${prefix}/about`]
  ];
  return `
    <a class="skip-link" href="#main-content">${l.skip}</a>
    <header class="site-header">
      <a class="brand-lockup" href="${prefix || "/"}" aria-label="Yinyu Zhu Photography home">
        <picture class="brand-mark">
          <source srcset="/assets/logo-yinyu-zhu-signature-transparent-520.webp" type="image/webp">
          <img class="brand-logo" src="/assets/logo-yinyu-zhu-signature-transparent-520.png" width="520" height="292" alt="Yinyu Zhu Photography">
        </picture>
      </a>
      <nav class="main-nav" aria-label="${locale === "zh" ? "主导航" : "Main navigation"}">
        ${navItems.map(([type, label, href]) => `<a href="${href}"${activeNavType === type ? ' aria-current="page"' : ""}>${label}</a>`).join("\n        ")}
      </nav>
      <div class="header-actions" role="group" aria-label="${locale === "zh" ? "社交链接与语言" : "Social links and language"}">
        ${site.author.socials.map((social) => `<a class="social-button${social.id === "xiaohongshu" ? " social-button-xiaohongshu" : ""}" href="${esc(social.href)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(social.label)}"><img src="${social.icon}" width="24" height="24" alt=""></a>`).join("")}
        <a class="language-switch" href="${equivalentHref}" lang="${locale === "zh" ? "en" : "zh-CN"}" hreflang="${locale === "zh" ? "en" : "zh-CN"}" aria-label="${locale === "zh" ? "Switch to English" : "切换到中文"}">${locale === "zh" ? "EN" : "中文"}</a>
      </div>
    </header>`;
}

function footerMarkup(locale) {
  const l = labels[locale];
  const prefix = localePrefix(locale);
  return `
    <footer class="archive-footer">
      <p>© 2026 Yinyu Zhu</p>
      <nav aria-label="${locale === "zh" ? "页脚导航" : "Footer navigation"}">
        <a href="${prefix}/commissions">${l.commissions}</a>
        <a href="${prefix}/about">${l.about}</a>
        <a href="${prefix}/rights">${l.rights}</a>
        <a href="mailto:${site.author.email}">${l.email}</a>
      </nav>
    </footer>`;
}

function pageShell({ locale, type, slug = null, title, description, image, imageAlt, main, scripts = [], bodyClass = "", ogType, jsonLd, headExtra = "", robots }) {
  const equivalentHref = equivalentPath(locale, type, slug);
  return `<!DOCTYPE html>
<html lang="${locale === "zh" ? "zh-CN" : "en"}" data-site-v2>
  <head>${headMarkup({ locale, type, slug, title, description, image, imageAlt, ogType, jsonLd, headExtra, robots })}
  </head>
  <body${bodyClass ? ` class="${bodyClass}"` : ""}>${headerMarkup(locale, type, equivalentHref)}
${main}
${footerMarkup(locale)}
${[...scripts, "/assets/site-header.js?v=1"].map((script) => `    <script src="${script}" defer></script>`).join("\n")}
  </body>
</html>\n`;
}

function photoHref(locale, photo) {
  return route(locale, "work", photo.slug);
}

function pictureMarkup(photo, locale, { sizes = "(max-width: 640px) 70vw, 33vw", eager = false, decorative = false, className = "", alt: altText } = {}) {
  const alt = decorative ? "" : altText ?? photoAccessibleText(photo, locale);
  const loading = eager ? "eager" : "lazy";
  const priority = eager ? ' fetchpriority="high"' : ' fetchpriority="low"';
  const width = photo.width || 1000;
  const height = photo.height || 1000;
  const aspectStyle = `aspect-ratio:${width} / ${height};--media-max-width:${(82 * width / height).toFixed(4)}vh`;
  if (skipImageBuild) {
    return `<picture${className ? ` class="${className}"` : ""} style="${aspectStyle}"><img src="${photo.thumb || photo.source}" width="${width}" height="${height}" style="${aspectStyle}" loading="${loading}"${priority} decoding="async" alt="${esc(alt)}"></picture>`;
  }
  const variantWidths = availableVariantWidths(photo);
  const srcset = (format) => variantWidths.map((value) => `${variantUrl(photo, value, format)} ${value}w`).join(", ");
  return `<picture${className ? ` class="${className}"` : ""} style="${aspectStyle}">
            <source type="image/avif" srcset="${srcset("avif")}" sizes="${esc(sizes)}">
            <source type="image/webp" srcset="${srcset("webp")}" sizes="${esc(sizes)}">
            <img src="${photo.source}" width="${width}" height="${height}" style="${aspectStyle}" loading="${loading}"${priority} decoding="async" alt="${esc(alt)}">
          </picture>`;
}

function storyPictureMarkup(story, locale, { eager = false, sizes = "(max-width: 640px) calc(100vw - 36px), 58vw" } = {}) {
  const baseName = path.basename(story.coverPhoto, path.extname(story.coverPhoto));
  const webpBase = `/assets/story/webp/${baseName}`;
  const loading = eager ? "eager" : "lazy";
  const aspectStyle = `aspect-ratio:${story.width} / ${story.height}`;
  return `<picture style="${aspectStyle}">
            <source type="image/webp" srcset="${webpBase}-960.webp 960w, ${webpBase}-large.webp ${Math.min(story.width, 1600)}w" sizes="${esc(sizes)}">
            <img src="${story.coverPhoto}" width="${story.width}" height="${story.height}" style="${aspectStyle}" loading="${loading}"${eager ? ' fetchpriority="high"' : ""} decoding="async" alt="${esc(text(story.alt, locale))}">
          </picture>`;
}

function photoTile(photo, locale, index = 1, className = "", group = "archive", sizes) {
  const places = photoPlaces(photo);
  const meta = [places.map((place) => text(place.name, locale)).join(", "), photo.year].filter(Boolean).join(" · ");
  const variantWidths = availableVariantWidths(photo);
  const lightboxWidth = variantWidths.at(-1);
  const optimizedAttributes = skipImageBuild ? "" : ` data-lightbox-avif-src="${variantUrl(photo, lightboxWidth, "avif")}" data-lightbox-webp-src="${variantUrl(photo, lightboxWidth, "webp")}"`;
  const accessibleText = photoAccessibleText(photo, locale);
  const linkLabel = locale === "zh" ? `查看${accessibleText}` : `View ${accessibleText}`;
  return `<a class="photo-tile is-visible ${className}" href="${photoHref(locale, photo)}" aria-label="${esc(linkLabel)}" data-lightbox-item data-lightbox-group="${esc(group)}" data-photo-id="${photo.id}" data-full-src="${photo.source}"${optimizedAttributes} data-title="${esc(text(photo.title, locale))}" data-alt="${esc(accessibleText)}" data-caption="${esc(photo.writtenCaption?.[locale] || "")}" data-meta="${esc(meta)}">
          <figure>${pictureMarkup(photo, locale, { eager: index === 0, ...(sizes ? { sizes } : {}) })}</figure>
        </a>`;
}

function lightboxMarkup(locale) {
  const l = labels[locale];
  return `
    <dialog class="lightbox archive-lightbox" id="lightbox" aria-labelledby="lightboxTitle" aria-describedby="lightboxMeta">
      <button class="lightbox-close" type="button" data-lightbox-close aria-label="${l.close}">×</button>
      <button class="lightbox-control lightbox-prev" type="button" data-lightbox-prev aria-label="${l.previous}">‹</button>
      <div class="lightbox-media"><picture data-lightbox-picture><source type="image/avif" data-lightbox-avif><source type="image/webp" data-lightbox-webp><img data-lightbox-image decoding="async" alt=""></picture></div>
      <button class="lightbox-control lightbox-next" type="button" data-lightbox-next aria-label="${l.next}">›</button>
      <div class="lightbox-info"><p class="lightbox-count" data-lightbox-count data-position-label="${esc(l.photoPosition("{current}", "{total}"))}" hidden></p><h2 id="lightboxTitle" data-lightbox-title></h2><p id="lightboxMeta" data-lightbox-meta></p><p data-lightbox-caption></p></div>
    </dialog>`;
}

function personJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Person",
    "@id": `${site.origin}/#yinyu-zhu`,
    name: "Yinyu Zhu",
    alternateName: "朱垠宇",
    url: `${site.origin}/`,
    sameAs: site.author.socials.map((item) => item.href)
  };
}

function homePage(locale) {
  const l = labels[locale];
  const home = site.home[locale];
  const selected = content.homePhotoIds.map((id) => photoById.get(id)).filter(Boolean);
  if (selected.length !== 9) throw new Error(`homePhotoIds in assets/photos/portfolio-data.js must list 9 existing photos, found ${selected.length}`);
  const frames = selected.map((photo, index) => `<a class="home-frame home-frame-${["one", "two", "three", "four", "five", "six", "seven", "eight", "nine"][index]}" href="${photoHref(locale, photo)}" aria-label="${esc(photoAccessibleText(photo, locale))}">${pictureMarkup(photo, locale, { sizes: index % 3 === 0 ? "(max-width: 620px) 70vw, 55vw" : "(max-width: 620px) 45vw, 30vw", eager: false, decorative: true })}</a>`).join("\n        ");
  const description = home.intro;
  return pageShell({
    locale,
    type: "home",
    title: locale === "zh" ? "Yinyu Zhu Photography｜朱垠宇摄影" : "Yinyu Zhu Photography Archive",
    description,
    image: selected[0]?.source,
    imageAlt: selected[0] ? photoAccessibleText(selected[0], locale) : "",
    headExtra: `    <link rel="preload" as="image" href="/assets/home/home-statement-volcano-phone.webp" media="(max-width: 620px)" fetchpriority="high">\n    <link rel="preload" as="image" href="/assets/home/home-statement-volcano-1920.webp" imagesrcset="/assets/home/home-statement-volcano-1920.webp 1x, /assets/home/home-statement-volcano-3840.webp 2x" media="(min-width: 621px)" fetchpriority="high">\n`,
    jsonLd: [personJsonLd(), {
      "@context": "https://schema.org",
      "@type": "WebSite",
      "@id": `${site.origin}/#website`,
      url: `${site.origin}/`,
      name: "Yinyu Zhu Photography",
      alternateName: "朱垠宇摄影",
      inLanguage: ["zh-CN", "en"]
    }],
    main: `    <main class="home-main" id="main-content" tabindex="-1">
      <h1 class="sr-only">Yinyu Zhu Photography｜朱垠宇摄影</h1>
      <section class="home-statement" aria-labelledby="homeStatementTitle">
        <p class="eyebrow">${home.eyebrow}</p>
        <h2 id="homeStatementTitle">${home.title}</h2>
        <div class="home-statement-copy"><p>${home.intro}</p><a class="home-text-link" href="${route(locale, "work", "archive")}"><span>${l.viewAll}</span><span aria-hidden="true">↗</span></a></div>
      </section>
      <section class="home-collage" aria-label="${locale === "zh" ? "精选摄影作品" : "Selected photography"}">${frames}</section>
    </main>`
  });
}

function workPage(locale) {
  const l = labels[locale];
  const selected = content.photos.filter((photo) => photo.featured);
  const intro = locale === "zh" ? "在移动、停留与观看之间，选出一些安静但重要的瞬间。" : "A quiet edit of people, places, and fragments collected across movement and stillness.";
  return pageShell({
    locale,
    type: "work",
    title: locale === "zh" ? "作品 | Yinyu Zhu Photography" : "Works | Yinyu Zhu Photography",
    description: intro,
    image: selected[0]?.source,
    imageAlt: selected[0] ? photoAccessibleText(selected[0], locale) : "",
    scripts: ["/assets/archive-interactions.js?v=archive-v2"],
    main: `    <main class="content-page work-page works-page" id="main-content" tabindex="-1">
      <section class="works-heading" aria-labelledby="worksTitle"><h1 class="section-page-title" id="worksTitle">${l.work}</h1><nav class="works-tabs" aria-label="${l.work}"><a class="is-active" href="${route(locale, "work")}" aria-current="page">${l.selected}</a><a href="${route(locale, "series")}">${l.series}</a><a href="${route(locale, "work", "archive")}">${l.index}</a></nav><p class="works-intro">${intro}</p></section>
      <section class="work-gallery" aria-label="${locale === "zh" ? "精选摄影作品" : "Selected photography"}"><div class="photo-wall selected-wall">${selected.map((photo, index) => photoTile(photo, locale, index, "", "selected", "(max-width: 620px) calc(100vw - 32px), (max-width: 900px) 50vw, 33vw")).join("\n")}</div></section>
    </main>${lightboxMarkup(locale)}`
  });
}

function workIndexPage(locale) {
  const l = labels[locale];
  const intro = locale === "zh" ? `按档案编号浏览全部 ${content.photos.length} 张作品。` : `Browse all ${content.photos.length} photographs in archive order.`;
  const mobileIndexSize = "(max-width: 620px) 44vw, (max-width: 900px) 50vw, 33vw";
  return pageShell({
    locale,
    type: "work",
    slug: "archive",
    title: locale === "zh" ? "全部作品 | Yinyu Zhu Photography" : "All Work | Yinyu Zhu Photography",
    description: intro,
    image: content.photos[0]?.source,
    imageAlt: content.photos[0] ? photoAccessibleText(content.photos[0], locale) : "",
    scripts: ["/assets/archive-interactions.js?v=archive-v2"],
    main: `    <main class="content-page work-page works-page" id="main-content" tabindex="-1">
      <section class="works-heading" aria-labelledby="archiveIndexTitle"><h1 class="section-page-title" id="archiveIndexTitle">${l.index}</h1><nav class="works-tabs" aria-label="${l.work}"><a href="${route(locale, "work")}">${l.selected}</a><a href="${route(locale, "series")}">${l.series}</a><a class="is-active" href="${route(locale, "work", "archive")}" aria-current="page">${l.index}</a></nav><p class="works-intro">${intro}</p></section>
      <section class="work-gallery" aria-label="${locale === "zh" ? "全部摄影作品" : "All photography"}"><div class="photo-wall index-wall">${content.photos.map((photo, index) => photoTile(photo, locale, index, "", "index", mobileIndexSize)).join("\n")}</div></section>
    </main>${lightboxMarkup(locale)}`
  });
}

function seriesIndexPage(locale) {
  const l = labels[locale];
  const intro = locale === "zh" ? "以观看主题整理的摄影章节，一张照片可以同时进入多个系列。" : "Photographic chapters organized by ways of seeing. A photograph may belong to more than one series.";
  const cards = content.series.map((entry, index) => {
    const cover = photoById.get(entry.coverPhoto);
    return `<a class="series-card" href="${route(locale, "series", entry.slug)}">${pictureMarkup(cover, locale, { eager: index === 0, decorative: true, sizes: "(max-width: 620px) calc(100vw - 36px), 50vw" })}<span class="series-card-copy"><strong>${esc(text(entry.title, locale))}</strong><span>${esc(text(entry.description, locale))}</span></span></a>`;
  }).join("\n");
  return pageShell({
    locale,
    type: "series",
    title: locale === "zh" ? "摄影系列 | Yinyu Zhu Photography" : "Series | Yinyu Zhu Photography",
    description: intro,
    image: photoById.get(content.series[0]?.coverPhoto)?.source,
    main: `    <main class="content-page work-page works-page" id="main-content" tabindex="-1"><section class="works-heading"><h1 class="section-page-title">${l.series}</h1><nav class="works-tabs" aria-label="${l.work}"><a href="${route(locale, "work")}">${l.selected}</a><a class="is-active" href="${route(locale, "series")}" aria-current="page">${l.series}</a><a href="${route(locale, "work", "archive")}">${l.index}</a></nav><p class="works-intro">${intro}</p></section><section class="series-view"><div class="series-grid">${cards}</div></section></main>`
  });
}

function seriesDetailPage(locale, entry) {
  const l = labels[locale];
  const photos = entry.photoIds.map((id) => photoById.get(id)).filter(Boolean);
  const cover = photoById.get(entry.coverPhoto) || photos[0];
  // Series loop, so the last one leads back to the first and every page ends with somewhere to go.
  const seriesList = content.series;
  const seriesIndex = seriesList.findIndex((candidate) => candidate.id === entry.id);
  const previous = seriesList[(seriesIndex - 1 + seriesList.length) % seriesList.length];
  const next = seriesList[(seriesIndex + 1) % seriesList.length];
  const seriesLink = (target, rel) => `<a rel="${rel}" href="${route(locale, "series", target.slug)}"><span>${rel === "prev" ? l.previousSeries : l.nextSeries}</span><strong>${esc(text(target.title, locale))}</strong></a>`;
  const pagination = seriesList.length > 1
    ? `<nav class="series-pagination" aria-label="${l.moreSeries}"><a class="series-pagination-index" href="${route(locale, "series")}">${l.allSeries}</a>${seriesList.length > 2 ? seriesLink(previous, "prev") : ""}${seriesLink(next, "next")}</nav>`
    : "";
  return pageShell({
    locale,
    type: "series",
    slug: entry.slug,
    title: `${text(entry.title, locale)} | Yinyu Zhu Photography`,
    description: text(entry.description, locale),
    image: cover?.source,
    imageAlt: cover ? photoAccessibleText(cover, locale) : "",
    scripts: ["/assets/archive-interactions.js?v=archive-v2"],
    main: `    <main class="content-page work-page works-page" id="main-content" tabindex="-1"><section class="works-heading"><p class="eyebrow"><a href="${route(locale, "series")}">${l.allSeries}</a></p><h1 class="section-page-title">${esc(text(entry.title, locale))}</h1><p class="works-intro">${esc(text(entry.description, locale))}</p></section><section class="work-gallery"><div class="photo-wall stack-wall">${photos.map((photo, index) => photoTile(photo, locale, index, "", `series-${entry.id}`, "(max-width: 620px) calc(100vw - 32px), (max-width: 900px) 50vw, 33vw")).join("\n")}</div></section>${pagination}</main>${lightboxMarkup(locale)}`
  });
}

function placesIndexPage(locale) {
  const l = labels[locale];
  const places = content.places;
  const firstCover = photoById.get(places[0]?.coverPhoto);
  const markers = places.map((place) => {
    // Same projection as the land dots in world-dots.json.
    const left = worldMapX(place.coordinates.longitude) * 100;
    const top = worldMapY(place.coordinates.latitude) * 100;
    const placeName = text(place.name, locale);
    const placeCountry = text(place.country, locale);
    const markerLabel = locale === "zh" ? `查看${placeName}的摄影作品` : `View photographs from ${placeName}`;
    return `<a class="archive-map-marker" href="${route(locale, "places", place.slug)}" style="--marker-x:${left.toFixed(3)}%;--marker-y:${top.toFixed(3)}%" aria-label="${esc(markerLabel)}" title="${esc(placeName)} · ${esc(placeCountry)}" data-place-label="${esc(placeName)}" data-place-country="${esc(placeCountry)}"><span aria-hidden="true"></span></a>`;
  }).join("\n");
  const mapLabel = locale === "zh"
    ? "世界摄影地图。可用滚轮、双指或加号、减号、零键缩放，放大后可拖动或用方向键移动。"
    : "World photography map. Zoom with the mouse wheel, two fingers, or the plus, minus and zero keys. When zoomed in, drag or use the arrow keys to move.";
  return pageShell({
    locale,
    type: "places",
    title: locale === "zh" ? "拍摄地点 | Yinyu Zhu Photography" : "Photographed Places | Yinyu Zhu Photography",
    description: locale === "zh" ? `朱垠宇摄影档案中的 ${places.length} 个拍摄地点。` : `${places.length} photographed places in the Yinyu Zhu Photography archive.`,
    image: firstCover?.source,
    scripts: ["/assets/archive-map.js?v=archive-v2"],
    main: `    <main id="main-content" tabindex="-1"><section class="atlas-hero archive-atlas" aria-labelledby="placesTitle"><h1 class="sr-only" id="placesTitle">${l.photographedPlaces}</h1><div class="map-stage" tabindex="0" aria-label="${esc(mapLabel)}"><canvas id="worldMapCanvas" class="world-map-canvas" aria-hidden="true" data-world-dots-src="/assets/world-dots.json?v=${worldDotsVersion}" data-map-aspect="${worldMapAspect.toFixed(6)}"></canvas><div class="archive-marker-layer">${markers}</div></div><div class="atlas-meta"><strong>${places.length}</strong><span>${l.photographedPlaces}</span></div></section></main>`
  });
}

function placeDetailPage(locale, place) {
  const l = labels[locale];
  const photos = place.photoIds.map((id) => photoById.get(id)).filter(Boolean);
  const cover = photoById.get(place.coverPhoto) || photos[0];
  const titleText = text(place.name, locale);
  const description = locale === "zh" ? `${titleText}的摄影作品，收录于朱垠宇摄影档案。` : `Photographs from ${titleText} in the Yinyu Zhu Photography archive.`;
  return pageShell({
    locale,
    type: "places",
    slug: place.slug,
    title: `${titleText}${locale === "zh" ? "摄影" : " Photography"} | Yinyu Zhu Photography`,
    description,
    image: cover?.source,
    imageAlt: cover ? photoAccessibleText(cover, locale) : "",
    scripts: ["/assets/archive-interactions.js?v=archive-v2"],
    main: `    <main class="content-page work-page works-page" id="main-content" tabindex="-1"><section class="works-heading"><p class="eyebrow"><a href="${route(locale, "places")}">${l.allPlaces}</a></p><h1 class="section-page-title">${esc(titleText)}</h1><p class="works-intro">${esc(text(place.country, locale))} · ${photos.length} ${l.photos}</p></section><section class="work-gallery"><div class="photo-wall stack-wall">${photos.map((photo, index) => photoTile(photo, locale, index, "", `place-${place.id}`, "(max-width: 620px) calc(100vw - 32px), (max-width: 900px) 50vw, 33vw")).join("\n")}</div></section></main>${lightboxMarkup(locale)}`
  });
}

function storyHeading(story, locale) {
  if (locale !== "zh") return esc(text(story.title, locale));
  if (story.titlePhrases.join("") !== story.title.zh) {
    throw new Error(`${story.id}: titlePhrases must add up to the Chinese title`);
  }
  return story.titlePhrases.map(esc).join("<wbr>");
}

function storiesIndexPage(locale) {
  const l = labels[locale];
  const entries = content.stories.map((story, index) => {
    const storyTitle = text(story.title, locale);
    return `<article class="story-index-entry"><a class="story-index-image" href="${route(locale, "stories", story.slug)}" aria-label="${esc(storyTitle)}">${storyPictureMarkup(story, locale, { eager: index === 0, sizes: "(max-width: 640px) calc(100vw - 36px), 38vw" })}</a><div><p class="eyebrow">${l.story} ${story.archiveNumber}</p><h2><a href="${route(locale, "stories", story.slug)}">${storyHeading(story, locale)}</a></h2><p>${esc(story.excerpt[locale])}</p><a class="home-text-link" href="${route(locale, "stories", story.slug)}">${locale === "zh" ? "阅读故事" : "Read story"}<span aria-hidden="true">↗</span></a></div></article>`;
  }).join("\n");
  const first = content.stories[0];
  return pageShell({
    locale,
    type: "stories",
    title: locale === "zh" ? "故事 | Yinyu Zhu Photography" : "Stories | Yinyu Zhu Photography",
    description: locale === "zh" ? "朱垠宇写在照片旁边的话。" : "Notes written beside photographs by Yinyu Zhu.",
    image: first?.coverPhoto,
    imageAlt: text(first?.alt, locale),
    main: `    <main class="content-page story-page story-index-page" id="main-content" tabindex="-1"><header class="story-index-header"><h1 class="section-page-title">${l.stories}</h1></header><section class="story-index-list">${entries}</section></main>`
  });
}

function storyDetailPage(locale, story) {
  const l = labels[locale];
  const label = `${l.story} ${story.archiveNumber}`;
  const titleText = text(story.title, locale);
  const description = story.excerpt[locale];
  const photoNote = [text(story.location, locale), story.date].filter(Boolean).join(" · ");
  const paragraphs = text(story.body, locale).map((paragraph) => `<p>${esc(paragraph)}</p>`).join("");
  const index = content.stories.findIndex((entry) => entry.id === story.id);
  const previous = content.stories[index - 1];
  const next = content.stories[index + 1];
  const storyLink = (entry, direction) => entry ? `<a rel="${direction}" href="${route(locale, "stories", entry.slug)}"><span>${direction === "prev" ? (locale === "zh" ? "上一篇" : "Previous story") : (locale === "zh" ? "下一篇" : "Next story")}</span><strong>${esc(text(entry.title, locale))}</strong></a>` : "";
  const pagination = `<nav class="story-pagination" aria-label="${locale === "zh" ? "继续阅读" : "Continue reading"}"><a class="story-pagination-index" href="${route(locale, "stories")}">${l.allStories}</a>${storyLink(previous, "prev")}${storyLink(next, "next")}</nav>`;
  return pageShell({
    locale,
    type: "stories",
    slug: story.slug,
    title: `${titleText} | Yinyu Zhu Photography`,
    description,
    image: story.coverPhoto,
    imageAlt: text(story.alt, locale),
    ogType: "article",
    jsonLd: [{
      "@context": "https://schema.org",
      "@type": "CreativeWork",
      "@id": absolute(route(locale, "stories", story.slug)),
      name: titleText,
      description,
      image: absolute(story.coverPhoto),
      creator: { "@id": `${site.origin}/#yinyu-zhu` },
      inLanguage: locale === "zh" ? "zh-CN" : "en"
    }],
    main: `    <main class="content-page story-page story-detail-page" id="main-content" tabindex="-1"><article class="story-article"><header class="story-detail-header"><p class="eyebrow"><a href="${route(locale, "stories")}">${l.allStories}</a> · ${label}</p><h1 class="section-page-title">${storyHeading(story, locale)}</h1></header><figure class="story-photo story-photo-feature">${storyPictureMarkup(story, locale, { eager: true })}<figcaption>${esc(photoNote)}</figcaption></figure><div class="story-caption">${paragraphs}</div></article>${pagination}</main>`
  });
}

function aboutPage(locale) {
  const l = labels[locale];
  const paragraphs = site.about[locale].map((paragraph) => `<p>${esc(paragraph)}</p>`).join("\n          ");
  const contactRows = [
    site.author.email ? `<div><dt>${l.email}</dt><dd><a href="mailto:${site.author.email}">${site.author.email}</a></dd></div>` : "",
    site.author.wechat ? `<div><dt>${l.wechat}</dt><dd><strong>${esc(site.author.wechat)}</strong></dd></div>` : ""
  ].filter(Boolean).join("\n");
  return pageShell({
    locale,
    type: "about",
    title: locale === "zh" ? "关于朱垠宇 | Yinyu Zhu Photography" : "About Yinyu Zhu | Yinyu Zhu Photography",
    description: site.about[locale][0],
    image: "/assets/home/home-landscape.jpg",
    jsonLd: [personJsonLd()],
    main: `    <main class="about-minimal" id="main-content" tabindex="-1"><section class="about-minimal-content"><div class="about-minimal-section"><h1 class="section-page-title">${l.about}</h1>${paragraphs}</div><div class="about-minimal-section contact-panel" id="contact"><h2 class="about-minimal-title">${l.contact}</h2><dl class="contact-list">${contactRows}</dl><nav class="mobile-social-links" aria-label="${locale === "zh" ? "社交账号" : "Social profiles"}">${site.author.socials.map((social) => `<a href="${esc(social.href)}" target="_blank" rel="noopener noreferrer">${esc(social.label)}</a>`).join("")}</nav></div><div class="about-minimal-section commission-summary"><h2 class="about-minimal-title">${l.commissions}</h2><p>${locale === "zh" ? "人像与商业拍摄的案例和合作方式。" : "Portrait and commercial work, and how to commission it."}</p><p><a class="home-text-link" href="${route(locale, "commissions")}">${locale === "zh" ? "查看委托拍摄" : "View commissions"}<span aria-hidden="true">↗</span></a></p></div><div class="about-minimal-section rights-summary"><h2 class="about-minimal-title">${l.rights}</h2><p>${esc(site.rights[locale][0])}</p><p><a class="home-text-link" href="${route(locale, "rights")}">${l.imageRights}<span aria-hidden="true">↗</span></a></p></div></section></main>`
  });
}

function rightsPage(locale) {
  const l = labels[locale];
  return pageShell({
    locale,
    type: "rights",
    title: locale === "zh" ? "图片版权与授权 | Yinyu Zhu Photography" : "Image Rights and Licensing | Yinyu Zhu Photography",
    description: site.rights[locale][0],
    image: "/assets/home/home-landscape.jpg",
    main: `    <main class="about-minimal rights-page" id="main-content" tabindex="-1"><section class="about-minimal-content"><div class="about-minimal-section copyright-section"><h1 class="section-page-title">${l.rights}</h1>${site.rights[locale].map((paragraph) => `<p>${esc(paragraph)}</p>`).join("\n")}<p>${locale === "zh" ? "如需商业授权，请提前取得书面许可：" : "For commercial licensing, please obtain written permission in advance:"} <a href="mailto:${site.author.email}">${site.author.email}</a></p></div></section></main>`
  });
}

function photoDetailPage(locale, photo, index) {
  const l = labels[locale];
  const places = photoPlaces(photo);
  const relatedSeries = photo.series.map((id) => seriesById.get(id)).filter(Boolean);
  const previous = content.photos[(index - 1 + content.photos.length) % content.photos.length];
  const next = content.photos[(index + 1) % content.photos.length];
  const metadata = [
    ...places.map((place) => `<a href="${route(locale, "places", place.slug)}">${esc(text(place.name, locale))}</a>`),
    photo.year ? `<span>${photo.year}</span>` : "",
    ...relatedSeries.map((entry) => `<a href="${route(locale, "series", entry.slug)}">${esc(text(entry.title, locale))}</a>`)
  ].filter(Boolean).join("<span aria-hidden=\"true\"> · </span>");
  const titleText = text(photo.title, locale);
  const placeNames = places.map((place) => text(place.name, locale)).join(", ");
  const semanticTitle = [titleText, placeNames, photo.year].filter(Boolean).join(" · ");
  const description = photoDescription(photo, locale);
  const writtenCaption = photo.writtenCaption?.[locale];
  const canonicalPath = route(locale, "work", photo.slug);
  return pageShell({
    locale,
    type: "work",
    slug: photo.slug,
    title: `${semanticTitle} | Yinyu Zhu Photography`,
    description,
    image: photo.source,
    imageAlt: photoAccessibleText(photo, locale),
    ogType: "article",
    jsonLd: [{
      "@context": "https://schema.org",
      "@type": "ImageObject",
      "@id": absolute(canonicalPath),
      name: titleText,
      description,
      contentUrl: absolute(photo.source),
      creator: { "@type": "Person", "@id": `${site.origin}/#yinyu-zhu`, name: "Yinyu Zhu" },
      copyrightNotice: "© Yinyu Zhu. All rights reserved.",
      creditText: "Yinyu Zhu Photography",
      license: absolute(route(locale, "rights")),
      acquireLicensePage: `${absolute(route(locale, "about"))}#contact`,
      ...(photo.year ? { dateCreated: photo.year } : {}),
      ...(places.length ? { contentLocation: places.map((place) => ({ "@type": "Place", name: text(place.name, locale) })) } : {}),
      inLanguage: locale === "zh" ? "zh-CN" : "en"
    }],
    main: `    <main class="photo-detail-page" id="main-content" tabindex="-1"><article class="photo-detail"><header><p class="eyebrow"><a href="${route(locale, "work")}">${l.work}</a></p><h1>${esc(titleText)}</h1><p class="photo-detail-meta">${metadata}</p></header><figure>${pictureMarkup(photo, locale, { eager: true, sizes: "(max-width: 760px) 70vw, 78vw" })}${writtenCaption ? `<figcaption>${esc(writtenCaption)}</figcaption>` : ""}</figure><p class="photo-copyright">${photo.copyright}</p><nav class="photo-pagination" aria-label="${locale === "zh" ? "相邻作品" : "Adjacent works"}"><a rel="prev" href="${photoHref(locale, previous)}"><span>${l.previous}</span><strong>${esc(text(previous.title, locale))}</strong></a><a rel="next" href="${photoHref(locale, next)}"><span>${l.next}</span><strong>${esc(text(next.title, locale))}</strong></a></nav></article></main>`
  });
}

// ---- Commissions (/commissions): client-facing portrait and commercial pages. Content: content/commissions.mjs.
const commissionData = content.commissions;
const commissionRobots = commissionData.searchVisible ? undefined : "noindex, follow";
// showCommercial: false in content/commissions.mjs holds the commercial section back (no pages, tab or link) until its content is ready.
const showCommercial = commissionData.showCommercial !== false;
const publishedCommissionCases = commissionData.cases.filter((entry) => showCommercial || entry.kind !== "commercial");

function commissionAlt(entry, locale, index) {
  const place = text(entry.place, locale);
  const count = entry.frames.length;
  if (entry.kind === "commercial") {
    const name = [text(entry.title, locale), place, entry.year].filter(Boolean).join(locale === "zh" ? "，" : ", ");
    return locale === "zh" ? `${name}，第 ${index + 1} 张` : `${name}, ${index + 1} of ${count}`;
  }
  return locale === "zh"
    ? `${[`${place}人像`, entry.year].filter(Boolean).join("，")}，第 ${index + 1} 张`
    : `${[`Portrait in ${place}`, entry.year].filter(Boolean).join(", ")}, ${index + 1} of ${count}`;
}

function commissionFrame(image, locale, { group, title, meta, alt, sizes, eager = false }) {
  const lightboxWidth = availableVariantWidths(image).at(-1);
  const optimizedAttributes = skipImageBuild ? "" : ` data-lightbox-avif-src="${variantUrl(image, lightboxWidth, "avif")}" data-lightbox-webp-src="${variantUrl(image, lightboxWidth, "webp")}"`;
  const label = locale === "zh" ? `放大查看：${alt}` : `View larger: ${alt}`;
  return `<a class="photo-tile is-visible commission-frame" id="${image.key}" href="#${image.key}" aria-label="${esc(label)}" data-lightbox-item data-lightbox-group="${esc(group)}" data-photo-id="${image.key}" data-full-src="${image.source}"${optimizedAttributes} data-title="${esc(title)}" data-alt="${esc(alt)}" data-caption="" data-meta="${esc(meta)}"><figure>${pictureMarkup(image, locale, { eager, sizes, alt })}</figure></a>`;
}

const commissionSections = { portrait: "portraits", commercial: "commercial" };

// Cases and steps marked draft: true in content/commissions.mjs show the finished layout with grey
// stand-ins and an "Example" tag. npm run validate fails while any of them is still on a page.
function draftAttribute(draft) {
  return draft ? " data-commission-draft" : "";
}

function draftTag(draft, locale) {
  return draft ? `<span class="commission-draft-tag">${labels[locale].example}</span>` : "";
}

function commissionCaseHref(locale, entry) {
  return route(locale, "commissions", `${commissionSections[entry.kind]}/${entry.id}`);
}

function commissionCaseHeading(entry, locale) {
  return entry.title ? text(entry.title, locale) : text(entry.place, locale);
}

function commissionCaseMeta(entry, locale) {
  return [entry.title ? text(entry.place, locale) : "", entry.year].filter(Boolean).join(" · ");
}

function commissionEmptyFrame(locale) {
  return `<div class="commission-frame-empty" data-commission-draft><span>${labels[locale].photo}</span></div>`;
}

function commissionFramesMarkup(entry, locale) {
  if (!entry.frames.length) return Array.from({ length: entry.placeholders }, () => commissionEmptyFrame(locale)).join("\n          ");
  const heading = commissionCaseHeading(entry, locale);
  const meta = commissionCaseMeta(entry, locale);
  const count = entry.frames.length;
  return entry.frames.map((image, index) => {
    // On phones the first photo, and a last photo left without a partner, run full width.
    const fullOnPhone = index === 0 || (index === count - 1 && count % 2 === 0);
    const sizes = `${fullOnPhone ? "(max-width: 620px) calc(100vw - 40px)" : "(max-width: 620px) calc(50vw - 26px)"}, (max-width: 900px) calc(50vw - 44px), 470px`;
    return commissionFrame(image, locale, {
      group: `commission-${entry.id}`,
      title: heading,
      meta,
      alt: commissionAlt(entry, locale, index),
      sizes,
      eager: index < 2
    });
  }).join("\n          ");
}

// On the Portraits and Commercial pages each case shows its first three photos and links to its own page.
function commissionCasePreview(entry, locale) {
  const l = labels[locale];
  const href = commissionCaseHref(locale, entry);
  const heading = commissionCaseHeading(entry, locale);
  const meta = commissionCaseMeta(entry, locale);
  const frames = entry.frames.length
    ? entry.frames.slice(0, 3).map((image, index) => `<a class="commission-preview-frame" href="${href}" tabindex="-1" aria-hidden="true">${pictureMarkup(image, locale, { decorative: true, sizes: index === 0 ? "(max-width: 620px) calc(100vw - 40px), (max-width: 900px) 33vw, 300px" : "(max-width: 620px) calc(50vw - 26px), (max-width: 900px) 33vw, 300px" })}</a>`).join("")
    : Array.from({ length: Math.min(3, entry.placeholders) }, () => commissionEmptyFrame(locale)).join("");
  return `
      <section class="commission-section commission-case-preview" id="${entry.id}" aria-labelledby="case-${entry.id}"${draftAttribute(entry.draft)}>
        <header class="commission-preview-header"><h2 class="commission-case-title" id="case-${entry.id}"><a href="${href}">${esc(heading)}</a></h2>${draftTag(entry.draft, locale)}${meta ? `<p class="commission-case-meta">${esc(meta)}</p>` : ""}${entry.summary ? `<p class="commission-case-summary">${esc(text(entry.summary, locale))}</p>` : ""}</header>
        <div class="commission-preview">
          <div class="commission-preview-frames">${frames}</div>
          <a class="home-text-link" href="${href}">${entry.kind === "portrait" ? l.viewSet : l.viewCase}<span aria-hidden="true">↗</span></a>
        </div>
      </section>`;
}

function commissionProcessMarkup(steps, locale, { id, title }) {
  const hasDraft = steps.some((step) => step.draft);
  return `
      <section class="commission-section commission-process" aria-labelledby="${id}"${draftAttribute(hasDraft)}>
        <div class="commission-process-label"><h2 class="commission-section-title" id="${id}">${title}</h2>${draftTag(hasDraft, locale)}</div>
        <ol class="commission-steps">${steps.map((step) => `<li${draftAttribute(step.draft)}><h3>${esc(text(step.title, locale))}</h3><p>${esc(text(step.text, locale))}</p></li>`).join("")}</ol>
      </section>`;
}

function commissionContactMarkup(locale) {
  const l = labels[locale];
  const subject = encodeURIComponent(text(commissionData.contact.mailSubject, locale));
  return `
      <section class="commission-section commission-contact" id="contact" aria-labelledby="commissionContactTitle">
        <h2 class="commission-section-title" id="commissionContactTitle">${l.contact}</h2>
        <div class="commission-contact-body">
          <p class="commission-contact-prompt">${esc(text(commissionData.contact.prompt, locale))}</p>
          <dl class="commission-contact-list">
            <div><dt>${l.email}</dt><dd><a href="mailto:${site.author.email}?subject=${subject}">${site.author.email}</a></dd></div>
            ${site.author.wechat ? `<div><dt>${l.wechat}</dt><dd>${esc(site.author.wechat)}</dd></div>` : ""}
            <div><dt>${l.socials}</dt><dd class="commission-social-links">${site.author.socials.map((social) => `<a href="${esc(social.href)}" target="_blank" rel="noopener noreferrer">${esc(social.label)}</a>`).join("")}</dd></div>
          </dl>
        </div>
      </section>`;
}

function commissionHeroImage(key, locale, { alt, caption, eager = true } = {}) {
  const image = commissionData.imageByKey.get(key);
  return `<figure class="commission-hero-image">${pictureMarkup(image, locale, { eager, alt, sizes: "(max-width: 900px) calc(100vw - 40px), 540px" })}${caption ? `<figcaption>${esc(caption)}</figcaption>` : ""}</figure>`;
}

// Tabs for moving between the commission pages, in the same style as the Works page tabs.
// On a case page the tab of its list is highlighted but is not the current page.
function commissionTabs(locale, activeKey, { isCurrentPage = true } = {}) {
  const l = labels[locale];
  const items = [
    ["overview", l.overview, route(locale, "commissions")],
    ["portraits", l.portraits, route(locale, "commissions", "portraits")],
    ...(showCommercial ? [["commercial", l.commercial, route(locale, "commissions", "commercial")]] : [])
  ];
  const links = items.map(([key, label, href]) => {
    if (key !== activeKey) return `<a href="${href}">${label}</a>`;
    return `<a class="is-active" href="${href}"${isCurrentPage ? ' aria-current="page"' : ""}>${label}</a>`;
  }).join("");
  return `<div class="commission-tabs-row"><nav class="works-tabs commission-tabs" aria-label="${l.commissions}">${links}</nav></div>`;
}

function commissionPageShell(locale, { slug = null, activeKey = "overview", isCurrentPage = true, title, description, image, imageAlt, main, lightbox = false }) {
  const tabs = commissionTabs(locale, activeKey, { isCurrentPage });
  return pageShell({
    locale,
    type: "commissions",
    slug,
    title,
    description,
    image,
    imageAlt,
    robots: commissionRobots,
    bodyClass: "commission-site",
    scripts: lightbox ? ["/assets/archive-interactions.js?v=archive-v2"] : [],
    main: `${main.replace('<div class="commission-inner">', `${tabs}\n      <div class="commission-inner">`)}${lightbox ? lightboxMarkup(locale) : ""}`
  });
}

function commissionsLandingPage(locale) {
  const l = labels[locale];
  const landing = commissionData.landing;
  const cover = commissionData.imageByKey.get(landing.cover);
  const coverCase = commissionData.cases.find((entry) => entry.frames.includes(cover));
  const coverAlt = coverCase ? commissionAlt(coverCase, locale, coverCase.frames.indexOf(cover)) : text(landing.title, locale);
  const countries = new Set(content.places.map((place) => place.country.zh)).size;
  const archiveLine = locale === "zh"
    ? `摄影档案里有我在 ${countries} 个国家和地区、${content.places.length} 个地方拍的 ${content.photos.length} 张照片。`
    : `The archive holds ${content.photos.length} photographs from ${content.places.length} places in ${countries} countries and regions.`;
  const archivePhotos = landing.archivePhotoIds.map((id) => photoById.get(id)).map((photo) => `<a href="${photoHref(locale, photo)}" aria-label="${esc(photoAccessibleText(photo, locale))}">${pictureMarkup(photo, locale, { decorative: true, sizes: "(max-width: 900px) calc(33vw - 24px), 280px" })}</a>`).join("");
  const description = text(landing.lead, locale);
  return commissionPageShell(locale, {
    title: locale === "zh" ? "委托拍摄 | Yinyu Zhu Photography" : "Commissions | Yinyu Zhu Photography",
    description,
    image: cover.source,
    imageAlt: coverAlt,
    main: `    <main class="commission-page commission-landing" id="main-content" tabindex="-1">
      <div class="commission-inner">
      <section class="commission-hero" aria-labelledby="commissionsTitle">
        <div class="commission-hero-copy">
          <h1 class="section-page-title" id="commissionsTitle">${esc(text(landing.title, locale))}</h1>
          <p class="commission-lead">${esc(description)}</p>
          <p class="commission-meta">${esc(text(commissionData.base, locale))}</p>
        </div>
        ${commissionHeroImage(landing.cover, locale, { alt: coverAlt })}
      </section>
      <nav class="commission-paths" aria-label="${l.commissionTypes}">
        <a href="${route(locale, "commissions", "portraits")}"><span class="commission-path-title">${l.portraits}</span><span class="commission-path-text">${esc(text(landing.portraitsLine, locale))}</span><span class="commission-path-arrow" aria-hidden="true">→</span></a>
${showCommercial ? `        <a href="${route(locale, "commissions", "commercial")}"><span class="commission-path-title">${l.commercial}</span><span class="commission-path-text">${esc(text(landing.commercialLine, locale))}</span><span class="commission-path-arrow" aria-hidden="true">→</span></a>\n` : ""}      </nav>
      <section class="commission-section commission-archive" aria-labelledby="commissionArchiveTitle">
        <h2 class="commission-section-title" id="commissionArchiveTitle">${l.personalWork}</h2>
        <div class="commission-archive-body">
          <p>${esc(archiveLine)}</p>
          <div class="commission-archive-photos">${archivePhotos}</div>
          <a class="home-text-link" href="${route(locale, "home")}">${l.openArchive}<span aria-hidden="true">↗</span></a>
        </div>
      </section>${commissionContactMarkup(locale)}
      </div>
    </main>`
  });
}

function commissionPortraitsPage(locale) {
  const l = labels[locale];
  const portraits = commissionData.portraits;
  const cases = commissionData.cases.filter((entry) => entry.kind === "portrait");
  const coverCaption = [text(portraits.coverPlace, locale), portraits.coverYear].filter(Boolean).join(" · ");
  const coverAlt = locale === "zh"
    ? [`${text(portraits.coverPlace, locale)}人像`, portraits.coverYear].filter(Boolean).join("，")
    : [`Portrait in ${text(portraits.coverPlace, locale)}`, portraits.coverYear].filter(Boolean).join(", ");
  const cover = commissionData.imageByKey.get(portraits.cover);
  return commissionPageShell(locale, {
    slug: "portraits",
    activeKey: "portraits",
    title: locale === "zh" ? "人像委托 | Yinyu Zhu Photography" : "Portrait Commissions | Yinyu Zhu Photography",
    description: text(portraits.intro, locale),
    image: cover.source,
    imageAlt: coverAlt,
    main: `    <main class="commission-page commission-portraits" id="main-content" tabindex="-1">
      <div class="commission-inner">
      <section class="commission-hero" aria-labelledby="portraitsTitle">
        <div class="commission-hero-copy">
          <h1 class="section-page-title" id="portraitsTitle">${l.portraits}</h1>
          <p class="commission-lead">${esc(text(portraits.intro, locale))}</p>
          <p class="commission-meta">${esc(text(portraits.meta, locale))}</p>
        </div>
        ${commissionHeroImage(portraits.cover, locale, { alt: coverAlt, caption: coverCaption })}
      </section>${cases.map((entry) => commissionCasePreview(entry, locale)).join("")}${commissionProcessMarkup(portraits.process, locale, { id: "portraitProcessTitle", title: l.process })}${commissionContactMarkup(locale)}
      </div>
    </main>`
  });
}

function commissionCommercialPage(locale) {
  const l = labels[locale];
  const commercial = commissionData.commercial;
  const cases = commissionData.cases.filter((entry) => entry.kind === "commercial");
  const seriesCards = commercial.archiveSeriesIds.map((id) => seriesById.get(id)).map((entry) => {
    const cover = photoById.get(entry.coverPhoto);
    return `<a class="series-card" href="${route(locale, "series", entry.slug)}">${pictureMarkup(cover, locale, { decorative: true, sizes: "(max-width: 620px) calc(100vw - 40px), (max-width: 900px) 33vw, 290px" })}<span class="series-card-copy"><strong>${esc(text(entry.title, locale))}</strong><span>${esc(text(entry.description, locale))}</span></span></a>`;
  }).join("");
  const firstCover = cases.find((entry) => entry.frames.length)?.frames[0] ?? photoById.get(seriesById.get(commercial.archiveSeriesIds[0])?.coverPhoto);
  return commissionPageShell(locale, {
    slug: "commercial",
    activeKey: "commercial",
    title: locale === "zh" ? "商业委托 | Yinyu Zhu Photography" : "Commercial Commissions | Yinyu Zhu Photography",
    description: text(commercial.intro, locale),
    image: firstCover?.source,
    main: `    <main class="commission-page commission-commercial" id="main-content" tabindex="-1">
      <div class="commission-inner">
      <section class="commission-hero commission-hero-text" aria-labelledby="commercialTitle">
        <div class="commission-hero-copy">
          <h1 class="section-page-title" id="commercialTitle">${l.commercial}</h1>
          <p class="commission-lead">${esc(text(commercial.intro, locale))}</p>
          <p class="commission-meta">${esc(text(commissionData.base, locale))}</p>
        </div>
      </section>${cases.map((entry) => commissionCasePreview(entry, locale)).join("")}
      <section class="commission-section commission-series" aria-labelledby="commercialArchiveTitle">
        <div class="commission-series-header">
          <h2 class="commission-section-title" id="commercialArchiveTitle">${l.personalWork}</h2>
          <p>${esc(text(commercial.archiveNote, locale))}</p>
        </div>
        <div class="commission-series-grid">${seriesCards}</div>
      </section>${commercial.process?.length ? commissionProcessMarkup(commercial.process, locale, { id: "commercialProcessTitle", title: l.howItWorks }) : ""}
      <section class="commission-section commission-terms" aria-labelledby="commercialTermsTitle">
        <h2 class="commission-section-title" id="commercialTermsTitle">${l.terms}</h2>
        <div class="commission-terms-body">${text(commercial.terms, locale).map((paragraph) => `<p>${esc(paragraph)}</p>`).join("")}<a class="home-text-link" href="${route(locale, "rights")}">${l.imageRights}<span aria-hidden="true">↗</span></a></div>
      </section>${commissionContactMarkup(locale)}
      </div>
    </main>`
  });
}

// Each case has its own page, so one project can be sent to a client on its own.
function commissionCasePage(locale, entry) {
  const l = labels[locale];
  const section = commissionSections[entry.kind];
  const isPortrait = entry.kind === "portrait";
  const siblings = commissionData.cases.filter((candidate) => candidate.kind === entry.kind);
  const index = siblings.indexOf(entry);
  const previous = siblings[index - 1];
  const next = siblings[index + 1];
  const heading = commissionCaseHeading(entry, locale);
  const summary = entry.summary ? text(entry.summary, locale) : "";
  const place = text(entry.place, locale);
  const cover = entry.frames[0];
  const description = summary || (isPortrait
    ? (locale === "zh" ? `${place}人像${entry.year ? `，${entry.year}` : ""}。朱垠宇的委托拍摄。` : `Portrait session in ${place}${entry.year ? `, ${entry.year}` : ""}. Commissioned work by Yinyu Zhu.`)
    : `${heading}${commissionCaseMeta(entry, locale) ? ` · ${commissionCaseMeta(entry, locale)}` : ""}`);
  const facts = [
    place ? { label: l.place, value: place } : null,
    entry.year ? { label: l.year, value: entry.year } : null,
    ...(entry.facts ?? []).map((fact) => ({ label: text(fact.label, locale), value: text(fact.value, locale) }))
  ].filter(Boolean);
  const factsMarkup = `<dl class="commission-facts">${facts.map((fact) => `<div><dt>${esc(fact.label)}</dt><dd>${esc(fact.value)}</dd></div>`).join("")}</dl>`;
  const body = entry.body ? `<div class="commission-case-body">${text(entry.body, locale).map((paragraph) => `<p>${esc(paragraph)}</p>`).join("")}</div>` : "";
  const caseLink = (target, rel) => target ? `<a rel="${rel}" href="${commissionCaseHref(locale, target)}"><span>${rel === "prev" ? l.previousCase : l.nextCase}</span><strong>${esc(commissionCaseHeading(target, locale))}</strong></a>` : "";
  const pagination = `
      <nav class="commission-pagination" aria-label="${l.moreCases}"><a class="commission-pagination-index" href="${route(locale, "commissions", section)}">${isPortrait ? l.allPortraits : l.allCommercial}</a>${caseLink(previous, "prev")}${caseLink(next, "next")}</nav>`;
  return commissionPageShell(locale, {
    slug: `${section}/${entry.id}`,
    activeKey: section,
    isCurrentPage: false,
    title: `${heading}${isPortrait ? (locale === "zh" ? " · 人像" : " · Portraits") : ""} | Yinyu Zhu Photography`,
    description,
    image: cover?.source,
    imageAlt: cover ? commissionAlt(entry, locale, 0) : "",
    lightbox: entry.frames.length > 0,
    main: `    <main class="commission-page commission-case-page" id="main-content" tabindex="-1"${draftAttribute(entry.draft)}>
      <div class="commission-inner">
      <section class="commission-hero commission-hero-text" aria-labelledby="caseTitle">
        <div class="commission-hero-copy">
          <h1 class="section-page-title" id="caseTitle">${esc(heading)}</h1>${draftTag(entry.draft, locale)}
          ${summary ? `<p class="commission-lead">${esc(summary)}</p>` : ""}
        </div>
      </section>
      <div class="commission-section commission-case">
        <div class="commission-case-header">${factsMarkup}</div>
        <div class="commission-case-content">${body}<div class="commission-frames">
          ${commissionFramesMarkup(entry, locale)}
        </div></div>
      </div>${pagination}${commissionContactMarkup(locale)}
      </div>
    </main>`
  });
}

function notFoundPage(locale = "zh") {
  const prefix = localePrefix(locale);
  const equivalentHref = locale === "zh" ? "/en/404" : "/404";
  const message = locale === "zh"
    ? "这个页面可能已经移动，或者链接并不存在。"
    : "This page may have moved, or the link may not exist.";
  return `<!DOCTYPE html>
<html lang="${locale === "zh" ? "zh-CN" : "en"}" data-site-v2>
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex, follow">
    <meta name="theme-color" content="#fafafa">
    <title>${locale === "zh" ? "页面不存在" : "Page not found"} | Yinyu Zhu Photography</title>
    <link rel="icon" href="/favicon.ico" sizes="any">
    <link rel="stylesheet" href="/styles.css?v=archive-v2">
  </head>
  <body>${headerMarkup(locale, null, equivalentHref)}
    <main class="not-found-page" id="main-content" tabindex="-1"><p class="eyebrow">404</p><h1>${locale === "zh" ? "页面不存在" : "Page not found"}</h1><p>${message}</p><p><a class="home-text-link" href="${prefix || "/"}">${locale === "zh" ? "返回首页" : "Return home"}<span aria-hidden="true">↗</span></a></p></main>
${footerMarkup(locale)}
  </body>
</html>\n`;
}

for (const locale of ["zh", "en"]) {
  await writeRoute(route(locale, "home"), homePage(locale));
  await writeRoute(route(locale, "work"), workPage(locale));
  await writeRoute(route(locale, "work", "archive"), workIndexPage(locale));
  await writeRoute(route(locale, "series"), seriesIndexPage(locale));
  await writeRoute(route(locale, "places"), placesIndexPage(locale));
  await writeRoute(route(locale, "stories"), storiesIndexPage(locale));
  await writeRoute(route(locale, "about"), aboutPage(locale));
  await writeRoute(route(locale, "rights"), rightsPage(locale));
  await writeRoute(route(locale, "commissions"), commissionsLandingPage(locale));
  await writeRoute(route(locale, "commissions", "portraits"), commissionPortraitsPage(locale));
  if (showCommercial) await writeRoute(route(locale, "commissions", "commercial"), commissionCommercialPage(locale));
  for (const entry of publishedCommissionCases) await writeRoute(commissionCaseHref(locale, entry), commissionCasePage(locale, entry));
  for (const [index, photo] of content.photos.entries()) await writeRoute(route(locale, "work", photo.slug), photoDetailPage(locale, photo, index));
  for (const entry of content.series) await writeRoute(route(locale, "series", entry.slug), seriesDetailPage(locale, entry));
  for (const place of content.places) await writeRoute(route(locale, "places", place.slug), placeDetailPage(locale, place));
  for (const story of content.stories) await writeRoute(route(locale, "stories", story.slug), storyDetailPage(locale, story));
}

await fs.writeFile(path.join(outputRoot, "404.html"), notFoundPage("zh"));
await fs.mkdir(path.join(outputRoot, "en"), { recursive: true });
await fs.writeFile(path.join(outputRoot, "en/404.html"), notFoundPage("en"));

const allRoutes = [];
for (const locale of ["zh", "en"]) {
  for (const type of ["home", "work", "series", "places", "stories", "about", "rights"]) allRoutes.push({ path: route(locale, type), image: null });
  allRoutes.push({ path: route(locale, "work", "archive"), image: null });
  for (const photo of content.photos) allRoutes.push({ path: route(locale, "work", photo.slug), image: photo.source });
  for (const entry of content.series) allRoutes.push({ path: route(locale, "series", entry.slug), image: photoById.get(entry.coverPhoto)?.source });
  for (const place of content.places) allRoutes.push({ path: route(locale, "places", place.slug), image: photoById.get(place.coverPhoto)?.source });
  for (const story of content.stories) allRoutes.push({ path: route(locale, "stories", story.slug), image: story.coverPhoto });
  // Commission pages stay out of the sitemap while content/commissions.mjs keeps them out of search.
  if (commissionData.searchVisible) {
    allRoutes.push({ path: route(locale, "commissions"), image: commissionData.imageByKey.get(commissionData.landing.cover).source });
    allRoutes.push({ path: route(locale, "commissions", "portraits"), image: commissionData.imageByKey.get(commissionData.portraits.cover).source });
    if (showCommercial) allRoutes.push({ path: route(locale, "commissions", "commercial"), image: null });
    for (const entry of publishedCommissionCases) {
      if (!entry.draft) allRoutes.push({ path: commissionCaseHref(locale, entry), image: entry.frames[0]?.source ?? null });
    }
  }
}

const sitemapRows = allRoutes.map((entry) => `  <url>\n    <loc>${esc(absolute(entry.path))}</loc>${entry.image ? `\n    <image:image><image:loc>${esc(absolute(entry.image))}</image:loc></image:image>` : ""}\n  </url>`).join("\n");
await fs.writeFile(path.join(outputRoot, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${sitemapRows}\n</urlset>\n`);
await fs.writeFile(path.join(outputRoot, "robots.txt"), `User-agent: *\nAllow: /\n\nSitemap: ${site.origin}/sitemap.xml\n`);
await fs.writeFile(path.join(outputRoot, "_redirects"), `/story /stories 301\n/en/story /en/stories 301\n/story.html /stories 301\n/work.html /work 301\n/places.html /places 301\n/about.html /about 301\n/copyright /rights 301\n/copyright.html /rights 301\n/en/copyright /en/rights 301\n`);
await fs.writeFile(path.join(outputRoot, "_headers"), `/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n  Strict-Transport-Security: max-age=31536000\n  Content-Security-Policy: frame-ancestors 'none'; object-src 'none'; base-uri 'self'\n  X-Frame-Options: DENY\n\n/assets/generated/*\n  Cache-Control: public, max-age=31536000, immutable\n\n/assets/world-dots.json\n  Cache-Control: public, max-age=31536000, immutable\n`);

const manifest = {
  generatedAt: new Date().toISOString(),
  outputRoot: path.relative(projectRoot, outputRoot),
  routes: allRoutes.length,
  photos: content.photos.length,
  places: content.places.length,
  series: content.series.length,
  stories: content.stories.length,
  imageBuild
};
await fs.writeFile(path.join(outputRoot, "build-manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(JSON.stringify(manifest, null, 2));
