import { icon } from "./icons.js";
import { t } from "./i18n.js";

const choices = [
  "folder", "home", "work", "book", "art", "music",
  "sport", "heart", "star", "calendar", "monitor", "code",
  "wallet", "cart", "plane", "coffee", "leaf", "camera",
];

export function iconPicker(selected = "folder") {
  const field = document.createElement("fieldset");
  field.className = "icon-picker";
  const legend = document.createElement("legend");
  legend.dataset.text = "categoryIcon";
  legend.textContent = t("categoryIcon");
  field.append(legend);
  for (const name of choices) {
    const label = document.createElement("label");
    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = "categoryIcon";
    radio.value = name;
    radio.defaultChecked = name === selected;
    label.dataset.title = radio.dataset.ariaLabel = "icon_" + name;
    label.title = t(label.dataset.title);
    radio.setAttribute("aria-label", label.title);
    label.append(radio, icon(name));
    field.append(label);
  }
  return field;
}
