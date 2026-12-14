// The Skyline mark: three blocks that rise like levels, and the next level above them.
// Colours come from the theme through the classes in base.css.
const MARK = '<polygon points="5.8,79.5 20.6,88 20.6,72.7 5.8,64.2" class="lg-a lg-l"/><polygon points="35.3,79.5 20.6,88 20.6,72.7 35.3,64.2" class="lg-a lg-r"/><polygon points="20.6,55.7 35.3,64.2 20.6,72.7 5.8,64.2" class="lg-a"/><polygon points="35.3,79.5 50,88 50,58.3 35.3,49.8" class="lg-a lg-l"/><polygon points="64.7,79.5 50,88 50,58.3 64.7,49.8" class="lg-a lg-r"/><polygon points="50,41.3 64.7,49.8 50,58.3 35.3,49.8" class="lg-a"/><polygon points="64.7,79.5 79.4,88 79.4,43.8 64.7,35.3" class="lg-a lg-l"/><polygon points="94.2,79.5 79.4,88 79.4,43.8 94.2,35.3" class="lg-a lg-r"/><polygon points="79.4,26.8 94.2,35.3 79.4,43.8 64.7,35.3" class="lg-a"/><polygon points="72.7,28.5 79.4,32.4 79.4,24.6 72.7,20.7" class="lg-p lg-l"/><polygon points="86.2,28.5 79.4,32.4 79.4,24.6 86.2,20.7" class="lg-p lg-r"/><polygon points="79.4,16.8 86.2,20.7 79.4,24.6 72.7,20.7" class="lg-p"/>';

export function logo(): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 100 100");
  svg.setAttribute("class", "logo");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = MARK;
  return svg;
}
