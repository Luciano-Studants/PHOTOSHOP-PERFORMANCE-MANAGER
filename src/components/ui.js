"use strict";

// Helpers minimos de DOM (sem bibliotecas).

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

function card(title) {
  const c = el("div", "card");
  if (title) c.appendChild(el("h3", null, title));
  return c;
}

function row(label, value, valueClass) {
  const r = el("div", "row");
  r.appendChild(el("span", "label", label));
  r.appendChild(el("span", valueClass || "", value));
  return r;
}

module.exports = { el, card, row };
