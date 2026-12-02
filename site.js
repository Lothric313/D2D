const header = document.querySelector('.header');
const brandOutline = header.querySelector('.brand-outline');
const navigation = document.querySelector('.nav');
const menu = document.querySelector('.menu-toggle');
const navLinks = [...navigation.querySelectorAll('a:not(.nav-book)')];
const sections = navLinks.map((link) => document.querySelector(link.hash));
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const services = [...document.querySelectorAll('.service')];
const serviceAnimations = new Map();
const serviceStates = new Map(services.map((service) => [service, service.open]));

// Keep native details behavior if JavaScript is unavailable.
services.forEach((service) => service.removeAttribute('name'));

function setServiceOpen(service, open) {
  if (serviceStates.get(service) === open) return;
  serviceStates.set(service, open);
  const start = service.getBoundingClientRect().height;
  serviceAnimations.get(service)?.cancel();
  service.open = true;
  const style = getComputedStyle(service);
  const end = open
    ? service.getBoundingClientRect().height
    : service.querySelector('summary').getBoundingClientRect().height + parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth);

  if (reducedMotion.matches) {
    service.open = open;
    return;
  }
  const animation = service.animate({ height: [`${start}px`, `${end}px`] }, {
    duration: 350, easing: 'cubic-bezier(.22, 1, .36, 1)', fill: 'forwards',
  });
  serviceAnimations.set(service, animation);
  animation.onfinish = () => {
    service.open = open;
    animation.cancel();
    serviceAnimations.delete(service);
  };
}

services.forEach((service) => service.querySelector('summary').addEventListener('click', (event) => {
  event.preventDefault();
  const open = !serviceStates.get(service);
  if (open) services.forEach((other) => { if (other !== service) setServiceOpen(other, false); });
  setServiceOpen(service, open);
}));

const servicesSection = document.querySelector('#services');
const servicesLayout = servicesSection.querySelector('.services-layout');
const servicesStripe = servicesSection.querySelector('.stripe');
const catalog = document.querySelector('#catalog');
const catalogOpen = document.querySelector('#catalog-open');
const catalogTitle = document.querySelector('#catalog-title');
const catalogBack = catalog.querySelector('#catalog-back');
const catalogSections = catalog.querySelector('#catalog-sections');
const catalogRows = [...catalogSections.querySelectorAll('.catalog-section')];
const catalogResults = catalog.querySelector('#catalog-results');
const catalogResultsTitle = catalog.querySelector('#catalog-results-title');
const catalogReturn = catalog.querySelector('#catalog-return');
let expandedCatalogToggle = null;
let pinnedCatalogToggle = null;
let selectedCatalogType = null;
let catalogReveal = null;
let catalogProductsFade = null;
let catalogItemAnimations = [];
let catalogCollapsedHeight = 0;
let catalogCollapsedTop = 0;
let catalogListScroll = null;
let catalogReturning = false;
const mobileCatalog = matchMedia('(max-width: 720px), (max-width: 960px) and (max-height: 520px) and (hover: none) and (pointer: coarse)');

function closeMobileCatalogSection() {
  for (const type of catalogSections.querySelectorAll('[data-catalog-type]')) {
    setCatalogControl(type, 'aria-pressed', false);
  }
  pinnedCatalogToggle = null;
  expandCatalogSection(null);
}

mobileCatalog.addEventListener('change', () => {
  if (selectedCatalogType) showCatalogProducts(null);
  closeMobileCatalogSection();
});

function catalogPanel(button) {
  return document.getElementById(button.getAttribute('aria-controls'));
}

function setCatalogControl(button, attribute, active) {
  if (!button) return;
  button.setAttribute(attribute, String(active));
  catalogPanel(button).hidden = !active;
}

function expandCatalogSection(toggle) {
  if (expandedCatalogToggle === toggle) return;
  setCatalogControl(expandedCatalogToggle, 'aria-expanded', false);
  expandedCatalogToggle = toggle;
  setCatalogControl(toggle, 'aria-expanded', true);
}

function animateCatalogRow(row, from, to, { offset = 0, reverse = false, fill = 'none' } = {}) {
  if (reducedMotion.matches || (Math.abs(to - from) < 1 && Math.abs(offset) < 1)) return null;
  const keyframes = {
    blockSize: [`${from}px`, `${to}px`],
    minBlockSize: ['0px', '0px'],
  };
  if (Math.abs(offset) >= 1) {
    keyframes.translate = reverse ? ['0 0', `0 ${offset}px`] : [`0 ${offset}px`, '0 0'];
  }
  return row.animate(keyframes, { duration: 360, easing: 'cubic-bezier(.22, 1, .36, 1)', fill });
}

function fadeCatalogOut(element) {
  if (reducedMotion.matches) return null;
  return element.animate({ opacity: [getComputedStyle(element).opacity, 0] }, {
    duration: 120, easing: 'ease-out', fill: 'forwards',
  });
}

function revealCatalogItems(panel) {
  if (reducedMotion.matches) return [];
  return [...panel.querySelectorAll('.catalog-grid > li, .catalog-empty')].map((item, index) =>
    item.animate({ opacity: [0, 1], translate: ['0 6px', '0 0'] }, {
      duration: 160, delay: Math.min(index * 28, 180), easing: 'ease-out', fill: 'backwards',
    })
  );
}

function showCatalogRowsBehind(row) {
  const background = document.createElement('div');
  background.className = 'catalog-return-background';
  background.setAttribute('aria-hidden', 'true');
  background.inert = true;
  for (const original of catalogRows) {
    const copy = original.cloneNode(true);
    copy.classList.remove('is-showing-products');
    copy.style.removeProperty('--catalog-row-top');
    copy.querySelector('.catalog-section-toggle').hidden = false;
    copy.querySelectorAll('.catalog-results-heading, .catalog-footer').forEach((element) => element.remove());
    copy.querySelectorAll('.catalog-type-products').forEach((element) => { element.hidden = true; });
    copy.querySelectorAll('[data-catalog-type]').forEach((element) => element.setAttribute('aria-pressed', 'false'));
    copy.querySelectorAll('[id]').forEach((element) => element.removeAttribute('id'));
    background.append(copy);
  }
  const scrollOffset = window.scrollY - (catalogListScroll ?? window.scrollY);
  background.style.translate = `0 ${scrollOffset}px`;
  catalogSections.prepend(background);
  return background;
}

function showCatalogProducts(type) {
  const previousRow = selectedCatalogType?.closest('.catalog-section');
  const selectedRow = type?.closest('.catalog-section');
  const start = selectedRow?.getBoundingClientRect();
  catalogReveal?.cancel();
  catalogReveal = null;
  catalogProductsFade?.cancel();
  catalogProductsFade = null;
  catalogItemAnimations.forEach((animation) => animation.cancel());
  catalogItemAnimations = [];
  setCatalogControl(selectedCatalogType, 'aria-pressed', false);
  selectedCatalogType = type;
  setCatalogControl(type, 'aria-pressed', true);

  if (previousRow && previousRow !== selectedRow) {
    previousRow.classList.remove('is-showing-products');
    previousRow.style.removeProperty('--catalog-row-top');
    previousRow.querySelector('.catalog-section-toggle').hidden = false;
  }
  catalogResults.hidden = !selectedRow;
  if (!selectedRow) {
    catalogListScroll = null;
    return;
  }
  if (selectedRow !== previousRow) {
    catalogCollapsedHeight = start.height;
    catalogCollapsedTop = start.top;
    catalogListScroll = selectedRow === catalogRows[0] && !mobileCatalog.matches ? null : window.scrollY;
    const toggle = selectedRow.querySelector('.catalog-section-toggle');
    toggle.hidden = true;
    catalogResultsTitle.textContent = toggle.textContent.trim();
    selectedRow.prepend(catalogResults);
    selectedRow.classList.add('is-showing-products');
    if (catalogListScroll !== null) {
      servicesSection.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
    selectedRow.style.setProperty('--catalog-row-top', `${selectedRow.getBoundingClientRect().top}px`);
  }
  const end = selectedRow.getBoundingClientRect();
  catalogReveal = animateCatalogRow(selectedRow, start.height, end.height, {
    offset: Math.max(0, start.top - end.top), fill: 'backwards',
  });
  catalogItemAnimations = revealCatalogItems(catalogPanel(type));
}

for (const row of catalogRows) {
  const toggle = row.querySelector('.catalog-section-toggle');
  const types = catalogPanel(toggle);
  row.addEventListener('pointerenter', (event) => {
    if (mobileCatalog.matches || event.pointerType !== 'mouse' || selectedCatalogType || catalog.inert) return;
    if (catalogSections.querySelector('[data-catalog-type]:focus-visible')) return;
    expandCatalogSection(toggle);
  });
  row.addEventListener('pointerleave', (event) => {
    if (mobileCatalog.matches || event.pointerType !== 'mouse' || selectedCatalogType || catalog.inert) return;
    if (expandedCatalogToggle !== toggle || types.querySelector(':focus-visible')) return;
    expandCatalogSection(pinnedCatalogToggle);
  });
}

function isCatalogMouseClick(event) {
  return event.pointerType === 'mouse'
    || (!event.pointerType && event.detail > 0 && matchMedia('(hover: hover)').matches);
}

catalogSections.addEventListener('click', async (event) => {
  if (catalogReturning) return;
  const toggle = event.target.closest('.catalog-section-toggle');
  if (toggle) {
    if (mobileCatalog.matches) {
      pinnedCatalogToggle = pinnedCatalogToggle === toggle ? null : toggle;
      expandCatalogSection(pinnedCatalogToggle);
      return;
    }
    if (isCatalogMouseClick(event)) return;
    const collapse = !selectedCatalogType && toggle === pinnedCatalogToggle;
    if (selectedCatalogType) showCatalogProducts(null);
    pinnedCatalogToggle = collapse ? null : toggle;
    expandCatalogSection(pinnedCatalogToggle);
    return;
  }
  const type = event.target.closest('[data-catalog-type]');
  if (!type) return;
  if (type === selectedCatalogType) {
    catalogProductsFade?.cancel();
    catalogProductsFade = null;
    return;
  }
  const enteringResults = !selectedCatalogType;
  if (!enteringResults) {
    const fade = fadeCatalogOut(catalogPanel(selectedCatalogType));
    catalogProductsFade?.cancel();
    catalogProductsFade = fade;
    if (fade) await Promise.allSettled([fade.finished]);
    if (catalogProductsFade !== fade || catalogReturning || catalog.inert) return;
  }
  showCatalogProducts(type);
  if (enteringResults) catalogResultsTitle.focus({ preventScroll: true });
});

catalogReturn.addEventListener('click', async (event) => {
  const type = selectedCatalogType;
  if (!type || catalogReturning) return;
  catalogReturning = true;
  const row = type.closest('.catalog-section');
  if (mobileCatalog.matches) {
    const listScroll = catalogListScroll;
    const fade = fadeCatalogOut(row);
    if (fade) await fade.finished;
    catalogReturning = false;
    if (!catalog.inert && selectedCatalogType === type) {
      showCatalogProducts(null);
      closeMobileCatalogSection();
      row.querySelector('.catalog-section-toggle').focus({ preventScroll: true });
      if (fade) catalogSections.animate({ opacity: [0, 1] }, { duration: 180, easing: 'ease-out' });
      if (listScroll !== null && Math.abs(window.scrollY - listScroll) >= 1) {
        window.scrollTo({ top: listScroll, behavior: fade ? 'smooth' : 'instant' });
      }
    }
    fade?.cancel();
    return;
  }
  const from = row.getBoundingClientRect();
  catalogReveal?.cancel();
  const background = showCatalogRowsBehind(row);
  const animation = animateCatalogRow(row, from.height, catalogCollapsedHeight, {
    offset: catalogCollapsedTop - from.top,
    reverse: true,
    fill: 'both',
  });
  catalogReveal = animation;
  const productsFade = fadeCatalogOut(catalogPanel(type));
  catalogProductsFade?.cancel();
  catalogProductsFade = productsFade;
  const buttonFade = fadeCatalogOut(catalogReturn);
  const animations = [animation, productsFade, buttonFade].filter(Boolean);
  if (animations.length) await Promise.allSettled(animations.map((effect) => effect.finished));
  catalogReturning = false;
  buttonFade?.cancel();
  if (catalogReveal !== animation || catalog.inert) {
    background.remove();
    productsFade?.cancel();
    return;
  }
  pinnedCatalogToggle = isCatalogMouseClick(event) ? null : expandedCatalogToggle;
  const listScroll = catalogListScroll;
  showCatalogProducts(null);
  if (listScroll !== null) window.scrollTo({ top: listScroll, behavior: 'instant' });
  background.remove();
  type.focus({ preventScroll: true });
});
const productDialog = document.querySelector('#product-dialog');
const productPhoto = document.querySelector('#product-photo');
const productMedia = productPhoto.parentElement;
const maxDialog = document.querySelector('#max-dialog');
const maxPhone = document.querySelector('#max-phone');
const maxStatus = document.querySelector('#max-status');
const orderTelegram = document.querySelector('#order-telegram');
const orderWhatsApp = document.querySelector('#order-whatsapp');
const phoneNumber = maxPhone.value.replace(/\D/g, '').replace(/^8(?=\d{10}$)/, '7');
let catalogTransitioning = false;

async function setCatalog(open) {
  if (catalogTransitioning || open === servicesSection.classList.contains('is-catalog-open')) return;
  catalogTransitioning = true;
  if (open) {
    showCatalogProducts(null);
    closeMobileCatalogSection();
  }
  servicesLayout.inert = true;
  catalog.inert = true;
  servicesSection.classList.add('is-catalog-moving');
  servicesSection.scrollIntoView({ block: 'start', behavior: 'instant' });
  servicesSection.classList.toggle('is-catalog-open', open);
  refreshLayout();

  const slides = [servicesLayout, servicesStripe, catalog].flatMap((panel) => panel.getAnimations());
  await Promise.allSettled(slides.map((animation) => animation.finished));

  servicesSection.classList.remove('is-catalog-moving');
  servicesSection.setAttribute('aria-labelledby', open ? 'catalog-title' : 'services-title');
  servicesLayout.inert = open;
  catalog.inert = !open;
  (open ? catalogTitle : catalogOpen).focus({ preventScroll: true });
  servicesSection.scrollIntoView({ block: 'start', behavior: 'instant' });
  catalogTransitioning = false;
  refreshLayout();
}

catalogOpen.hidden = false;
catalogOpen.addEventListener('click', () => setCatalog(true));
catalogBack.addEventListener('click', () => setCatalog(false));

function hideProductPhoto() {
  productMedia.hidden = true;
  productPhoto.removeAttribute('src');
}

function markMissingCatalogPhoto(photo) {
  const placeholder = document.createElement('span');
  placeholder.className = 'catalog-art catalog-art-empty';
  placeholder.textContent = 'Фото недоступно';
  photo.replaceWith(placeholder);
}

productPhoto.addEventListener('error', hideProductPhoto);
for (const photo of catalog.querySelectorAll('img.catalog-art')) {
  photo.addEventListener('error', () => markMissingCatalogPhoto(photo), { once: true });
  if (photo.complete && !photo.naturalWidth) markMissingCatalogPhoto(photo);
}

catalog.addEventListener('click', (event) => {
  const item = event.target.closest('.catalog-item');
  if (!item || catalogReturning || catalogProductsFade) return;

  const name = item.querySelector('strong').textContent;
  const price = item.querySelector('.price').textContent;
  document.querySelector('#product-name').textContent = name;
  document.querySelector('#product-price').textContent = price;
  const description = document.querySelector('#product-description');
  description.textContent = item.dataset.description || '';
  description.parentElement.hidden = !item.dataset.description;
  const photo = item.querySelector('img.catalog-art');
  if (photo) {
    productMedia.hidden = false;
    productPhoto.src = photo.src;
    productPhoto.alt = name;
  } else {
    hideProductPhoto();
  }
  const draft = encodeURIComponent(`Здравствуйте! Хочу приобрести «${name}».\nЦена: ${price}.\nПодскажите, пожалуйста, есть ли в наличии?`);
  orderTelegram.href = `https://t.me/D2D_avtozvuk?text=${draft}`;
  orderWhatsApp.href = `https://wa.me/${phoneNumber}?text=${draft}`;
  productDialog.showModal();
  productDialog.scrollTop = 0;
});

document.querySelectorAll('[data-max-contact]').forEach((link) => {
  link.setAttribute('aria-haspopup', 'dialog');
  link.addEventListener('click', (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    maxStatus.textContent = '';
    maxDialog.showModal();
  });
});
document.querySelector('#max-copy-phone').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(`+${phoneNumber}`);
    maxStatus.textContent = 'Номер скопирован.';
  } catch {
    maxPhone.focus();
    maxPhone.select();
    maxStatus.textContent = 'Номер выделен. Скопируйте его вручную.';
  }
});

const phoneLandscape = '(max-width: 960px) and (max-height: 520px) and (hover: none) and (pointer: coarse)';
const mobileLayout = matchMedia(`(max-width: 720px), ${phoneLandscape}`);
const compactHeader = matchMedia(`(max-width: 840px), ${phoneLandscape}`);
const main = document.querySelector('main');
const track = document.querySelector('.speaker-track');
const visual = document.querySelector('.speaker-visual');
const poster = document.querySelector('.speaker-poster');
const canvas = document.querySelector('#speaker');
const anchors = sections.map((section) => section.querySelector('.speaker-anchor'));
const poses = [
  [.06, -.72, -.08, .115],
  [.16, .72, .17],
  [-.18, -.53, -.17],
  [.20, .66, .12],
  [.13, -.57, -.20],
];

let points = [];
let outlineBounds;
let stripesBehindLogo = [];
let visualWidth = 0;
let speakerLoading = false;
let drawSpeaker = null;
let contextLost = false;
let frame = 0;
let wheel = null;
let needsMeasure = true;
let activeSection = navLinks.findIndex((link) => link.hasAttribute('aria-current'));
let requestedSection = null;

const clamp = (value) => Math.max(0, Math.min(1, value));
const smooth = (value) => value * value * (3 - 2 * value);

function measure() {
  const page = main.getBoundingClientRect();
  if (mobileLayout.matches) {
    points = sections.map((section) => ({ top: section.getBoundingClientRect().top - page.top }));
    return;
  }

  outlineBounds = brandOutline.getBoundingClientRect();
  stripesBehindLogo = anchors.map(({ parentElement }) => parentElement)
    .filter((stripe) => stripe !== servicesStripe)
    .map((stripe) => stripe.getBoundingClientRect())
    .filter(({ left, right }) => left < outlineBounds.right && right > outlineBounds.left)
    .map(({ top, right, bottom, left }) => ({ top: top + window.scrollY, right, bottom: bottom + window.scrollY, left }));
  points = sections.map((section, index) => {
    const bounds = section.getBoundingClientRect();
    const anchor = anchors[index].getBoundingClientRect();
    return {
      x: section === servicesSection
        ? bounds.left + servicesStripe.offsetLeft + servicesStripe.clientLeft + anchors[index].offsetLeft
        : anchor.left,
      y: anchor.top - page.top,
      top: bounds.top - page.top,
      bottom: bounds.bottom - page.top,
      clip: `inset(${bounds.top - page.top}px 0 ${page.bottom - bounds.bottom}px 0)`,
    };
  });

  visualWidth = visual.getBoundingClientRect().width;
  const preferredHandoff = window.innerHeight * .53;

  for (let index = 1; index < points.length; index++) {
    const previous = points[index - 1];
    const next = points[index];
    const departure = previous.y - previous.top;
    const arrival = next.y - next.top;
    const clearance = Math.max(visualWidth * .46 + 18, (departure - arrival) / 2 + 24);
    const seam = Math.max(departure - clearance + 24, Math.min(preferredHandoff, arrival + clearance - 24));
    const at = next.top - seam;
    previous.exit = { at, y: seam + clearance };
    next.entry = { at, y: seam - clearance };
  }

  for (const point of points) {
    const center = point.y - point.top;
    const incomingSpeed = point.entry ? (center - point.entry.y) / (point.top - point.entry.at) : Infinity;
    const outgoingSpeed = point.exit ? (point.exit.y - center) / (point.exit.at - point.top) : Infinity;
    point.speed = Math.min(.40, incomingSpeed, outgoingSpeed);
  }
}

function updateBrandOutline(scroll) {
  const movingStripe = servicesStripe.getBoundingClientRect();
  const stripe = movingStripe.left < outlineBounds.right && movingStripe.right > outlineBounds.left
    && movingStripe.top < outlineBounds.bottom && movingStripe.bottom > outlineBounds.top
    ? { top: movingStripe.top + scroll, bottom: movingStripe.bottom + scroll, left: movingStripe.left, right: movingStripe.right }
    : stripesBehindLogo.find(({ top, bottom }) => top < scroll + outlineBounds.bottom && bottom > scroll + outlineBounds.top);
  if (!stripe) {
    brandOutline.style.clipPath = '';
    return;
  }
  const insets = [stripe.top - scroll - outlineBounds.top, outlineBounds.right - stripe.right,
    outlineBounds.bottom + scroll - stripe.bottom, stripe.left - outlineBounds.left];
  brandOutline.style.clipPath = `inset(${insets.map((inset) => `${Math.max(0, inset)}px`).join(' ')})`;
}

function update(timestamp) {
  frame = 0;
  if (catalogTransitioning) requestFrame();
  if (needsMeasure) {
    measure();
    needsMeasure = false;
  }

  if (wheel) {
    const remaining = wheel.target - wheel.position;
    if (Math.abs(remaining) < .75) {
      window.scrollTo({ top: wheel.target, behavior: 'instant' });
      wheel = null;
    } else {
      const elapsed = wheel.timestamp ? Math.min(timestamp - wheel.timestamp, 40) : 1000 / 60;
      wheel.position += remaining * (1 - Math.exp(-elapsed / 76));
      wheel.timestamp = timestamp;
      window.scrollTo({ top: wheel.position, behavior: 'instant' });
      requestFrame();
    }
  }

  const scroll = window.scrollY;
  if (mobileLayout.matches) header.classList.toggle('is-scrolled', scroll > 0);
  else updateBrandOutline(scroll);
  const viewport = window.innerHeight;
  const nearestSection = Math.max(0, points.findLastIndex(({ top }) => top <= scroll + Math.min(viewport * .32, 220)));
  if (nearestSection === requestedSection) requestedSection = null;
  setActiveSection(requestedSection ?? nearestSection);
  if (mobileLayout.matches) return;

  const index = Math.max(0, points.findLastIndex(({ entry }) => !entry || entry.at <= scroll));
  const point = points[index];
  const offset = scroll - point.top;
  const animate = !reducedMotion.matches;
  const edge = offset < 0 ? point.entry : point.exit;
  const center = point.y - point.top;
  let y = animate ? scroll + center + offset * point.speed : point.y;

  if (animate && edge) {
    // The same nonzero slope meets on both sides of the resting position.
    const duration = edge.at - point.top;
    const progress = clamp(offset / duration);
    const startMotion = point.speed * duration;
    y = scroll + center + startMotion * progress + (edge.y - center - startMotion) * progress ** 2;
  }

  // The model passes behind the section edge before changing sides.
  track.style.clipPath = point.clip;
  visual.classList.toggle('is-in-services', sections[index] === servicesSection);
  const room = Math.min(y - point.top, point.bottom - y);
  const opacity = animate ? smooth(clamp((room + visualWidth * .42) / (visualWidth * .22))) : 1;
  visual.style.transform = `translate3d(${point.x}px, ${y}px, 0) translate(-50%, -50%)`;
  visual.style.opacity = opacity;
  if (!opacity || y + visualWidth / 2 < scroll || y - visualWidth / 2 > scroll + viewport) return;
  const [pitch, yaw, restRoll, offsetX = 0] = poses[index];
  const roll = restRoll + (animate ? 2 * Math.PI * offset / (point.bottom - point.top) : 0);
  if (drawSpeaker && !contextLost) {
    drawSpeaker(visualWidth, pitch, yaw, roll, offsetX);
    visual.classList.add('is-live');
  } else {
    const centering = index === 0 ? 'translate(3%, -1.4%) ' : '';
    poster.style.transform = `${centering}rotate(${roll - restRoll}rad) scaleX(${index % 2 ? -1 : 1})`;
  }
}

function requestFrame() {
  if (!frame) frame = requestAnimationFrame(update);
}

function refreshLayout() {
  needsMeasure = true;
  requestFrame();
}

function smoothWheel(event) {
  cancelSectionJump();
  if (event.target.closest?.('dialog, .services-catalog')) {
    wheel = null;
    return;
  }

  const mode = event.deltaMode;
  const { deltaX, deltaY } = event;
  const fineInput = mode === WheelEvent.DOM_DELTA_PIXEL && (Math.abs(deltaY) < 48 || !Number.isInteger(deltaY));
  if (!event.cancelable || mobileLayout.matches || reducedMotion.matches || fineInput || event.ctrlKey || event.metaKey || event.shiftKey || Math.abs(deltaX) >= Math.abs(deltaY)) {
    wheel = null;
    return;
  }

  event.preventDefault();
  const unit = mode === WheelEvent.DOM_DELTA_LINE ? 16 : mode === WheelEvent.DOM_DELTA_PAGE ? window.innerHeight : 1;
  const delta = deltaY * unit;
  if (!wheel || (wheel.target - wheel.position) * delta < 0) {
    wheel = { position: window.scrollY, target: window.scrollY, timestamp: 0 };
  }
  const limit = document.documentElement.scrollHeight - window.innerHeight;
  wheel.target = Math.max(0, Math.min(limit, wheel.target + delta));
  requestFrame();
}

function updateIndicator() {
  const link = navLinks[activeSection];
  if (!link?.offsetWidth) return;

  navigation.style.setProperty('--active-x', `${link.offsetLeft}px`);
  navigation.style.setProperty('--active-y', `${link.offsetTop}px`);
  navigation.style.setProperty('--active-width', `${link.offsetWidth}px`);
  navigation.style.setProperty('--active-height', `${link.offsetHeight}px`);
  navigation.classList.add('has-indicator');
}

function setActiveSection(index) {
  if (index === activeSection) return;

  navLinks[activeSection]?.removeAttribute('aria-current');
  navLinks[index].setAttribute('aria-current', 'location');
  activeSection = index;
  updateIndicator();
}

function cancelSectionJump() {
  if (requestedSection === null) return;
  requestedSection = null;
  requestFrame();
}

function setMenu(open) {
  menu.setAttribute('aria-expanded', String(open));
  navigation.classList.toggle('is-open', open);
  if (compactHeader.matches && !open) navigation.classList.remove('has-indicator');
  else updateIndicator();
}

menu.addEventListener('click', () => setMenu(menu.getAttribute('aria-expanded') !== 'true'));
header.addEventListener('click', (event) => {
  if (mobileLayout.matches && event.target === header) {
    setMenu(false);
    menu.focus({ preventScroll: true });
    return;
  }

  const link = event.target.closest('a');
  if (!link || event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;

  const target = navLinks.findIndex((item) => item.hash === link.hash);
  if (target === -1) return;

  wheel = null;
  requestedSection = target;
  setActiveSection(target);
  setMenu(false);
});
document.addEventListener('keydown', (event) => {
  wheel = null;
  if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)) cancelSectionJump();
  if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    setMenu(false);
    menu.focus();
  }
});

const reveal = new IntersectionObserver((entries, observer) => {
  for (const entry of entries) {
    if (entry.isIntersecting) {
      entry.target.classList.add('is-visible');
      observer.unobserve(entry.target);
    }
  }
}, { threshold: .1 });
document.body.classList.add('has-reveal');
document.querySelectorAll('.reveal').forEach((element) => reveal.observe(element));

const sizes = new ResizeObserver(refreshLayout);
sections.forEach((section) => sizes.observe(section));
const navSizes = new ResizeObserver(updateIndicator);
navLinks.forEach((link) => navSizes.observe(link));
window.addEventListener('resize', refreshLayout);
window.addEventListener('scroll', requestFrame, { passive: true });
window.addEventListener('wheel', smoothWheel, { passive: false });
window.addEventListener('pointerdown', () => {
  wheel = null;
  cancelSectionJump();
}, { passive: true });
window.addEventListener('hashchange', () => { wheel = null; });
reducedMotion.addEventListener('change', () => {
  wheel = null;
  requestFrame();
});
compactHeader.addEventListener('change', () => setMenu(false));
canvas.addEventListener('webglcontextlost', (event) => {
  event.preventDefault();
  contextLost = true;
  visual.classList.remove('is-live');
  requestFrame();
});
canvas.addEventListener('webglcontextrestored', () => {
  contextLost = false;
  requestFrame();
});

async function loadDesktopSpeaker() {
  if (mobileLayout.matches || speakerLoading || drawSpeaker) return;
  speakerLoading = true;
  try {
    const { createSpeaker } = await import('./subwoofer.js');
    if (mobileLayout.matches) return;
    drawSpeaker = createSpeaker(canvas, requestFrame);
    requestFrame();
  } catch (error) {
    console.warn('D2D: используется изображение сабвуфера', error);
  } finally {
    speakerLoading = false;
  }
}

mobileLayout.addEventListener('change', () => {
  wheel = null;
  refreshLayout();
  loadDesktopSpeaker();
});
requestFrame();
loadDesktopSpeaker();
