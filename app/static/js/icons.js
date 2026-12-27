const paths = {
  details: "M5 3h14v18H5zM9 8h6M9 12h6M9 16h3",
  link: "M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7L12 5m2 6a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7L12 19",
  infinity: "M12 12C8 6 2 5 2 12s6 6 10 0 10-7 10 0-6 6-10 0Z",
  focus: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 1v5m0 12v5M1 12h5m12 0h5M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z",
  play: "M6 4l13 8-13 8z",
  pause: "M8 5v14m8-14v14",
  reset: "M3 4v6h6M3 10a9 9 0 1 1 1 7",
  chart: "M3 3v18h18M8 16v-5m5 5V5m5 11V8",
  down: "m5 9 7 7 7-7",
  monitor: "M4 4h16q2 0 2 2v9q0 2-2 2H4q-2 0-2-2V6q0-2 2-2ZM12 17v4m-4 0h8",
  sun: "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5",
  moon: "M20.9 13.1A9 9 0 0 1 10.9 3 9.1 9.1 0 1 0 20.9 13.1Z",
  plus: "M12 4v16M4 12h16",
  close: "M6 6l12 12M6 18L18 6",
  move: "M20 11V8H11L8 5H3v14h8m2-3h9m-4-4 4 4-4 4",
  trash: "M3 6h18M9 6V3h6v3M5 6l1 13q0 2 2 2h8q2 0 2-2l1-13M10 10v7m4-7v7",
  check: "m4 12 5 5L20 6",
  left: "m15 5-7 7 7 7",
  right: "m9 5 7 7-7 7",
  up: "m5 15 7-7 7 7",
  nextDay: "M20 11V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5M7 2v4m9-4v4M3 9h17m-7 8h9m-4-4 4 4-4 4",
  calendar: "M5 5h14a3 3 0 0 1 3 3v11a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3ZM7 2v6m10-6v6M2 11h20M7 15h.25M12 15h.25m4.75 0h.25M7 18h.25M12 18h.25",
  star: "m12 2 3.1 6.5 7.1 1-5.1 5 1.2 7.1-6.3-3.4-6.3 3.4 1.2-7.1-5.1-5 7.1-1Z",
  folder: "M3 5a1 1 0 0 1 1-1h5l3 3h8a1 1 0 0 1 1 1v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
  work: "M9 6V4q0-2 2-2h2q2 0 2 2v2M5 6h14a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3ZM2 11q10 5 20 0M12 12v3",
  book: "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14",
  art: "M5 15 17 3a3 3 0 0 1 4 4L9 19l-6 2zM14 6l4 4M5 15l4 4",
  sport: "M3 10q2 2 5 0l4-5 4 6 5 3q1 1 1 3a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2zM3 16h18m-9-7-2 2m5 0-2 2",
  music: "M9 17V5l12-3v13M9 9l12-3M9 17a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0ZM21 15a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0Z",
  heart: "M12 21 3.7 12.5C-1.5 6.5 6 0 12 6c6-6 13.5.5 8.3 6.5Z",
  code: "m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16",
  wallet: "M3 8V6q0-2 2-2h13v4M5 8h15v12H5q-2 0-2-2V6q0 2 2 2ZM21 12h-5a2 2 0 0 0 0 4h5Z",
  cart: "M2 3h3l3 13h11l3-9H6m4 13a1 1 0 1 1-2 0 1 1 0 1 1 2 0m9 0a1 1 0 1 1-2 0 1 1 0 1 1 2 0",
  plane: "m3 8 2-2 9 2 5-5q3-2 2 2l-5 5 2 9-2 2-4-7-4 4v3l-2 1-1-3-3-1 1-2h3l4-4Z",
  coffee: "M3 8h14v7a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6ZM17 9h2a3 3 0 1 1 0 6h-2M6 2v2m4-2v2m4-2v2",
  leaf: "M6 18C0 10 7 5 13 5q5 0 8-3c1 14-5 21-15 16ZM3 21l12-11",
  camera: "M3 7h4l2-3h6l2 3h4q1 0 1 1v11q0 1-1 1H3q-1 0-1-1V8q0-1 1-1ZM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
  home: "M3 10 12 3l9 7v10H3zM10 20v-7h4v7",
};

export function icon(name) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", paths[name]);
  svg.append(path);
  return svg;
}

export function insertIcons() {
  for (const node of document.querySelectorAll("[data-icon]")) {
    node.replaceWith(icon(node.dataset.icon));
  }
}
