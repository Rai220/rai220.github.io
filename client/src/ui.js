export const select = (selector) => document.querySelector(selector);
document.documentElement.classList.add("js");
const language = select(".language");
function updateLanguageLink() {
  language.hash = location.hash;
}
updateLanguageLink();
window.addEventListener("hashchange", updateLanguageLink);
const menu = select("#menu");
function closeMenu() {
  menu.setAttribute("aria-expanded", "false");
}
menu.onclick = () =>
  menu.setAttribute(
    "aria-expanded",
    String(menu.getAttribute("aria-expanded") !== "true"),
  );
document.addEventListener("click", (event) => {
  if (!menu.contains(event.target)) closeMenu();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && menu.getAttribute("aria-expanded") === "true") {
    closeMenu();
    menu.focus();
  }
});
select("header").onfocusout = (event) => {
  if (!event.currentTarget.contains(event.relatedTarget)) closeMenu();
};
const buttons = document.querySelectorAll(".filters button");
function filter(selected) {
  for (const button of buttons) {
    button.setAttribute("aria-pressed", String(button === selected));
    document.getElementById(button.getAttribute("aria-controls")).hidden =
      button !== selected;
  }
}
for (const button of buttons) button.onclick = () => filter(button);
filter(buttons[0]);
const paper = select("#research");
function expand() {
  if (location.hash === "#research") paper.open = true;
}
for (const link of document.querySelectorAll('[href="#research"]'))
  link.onclick = () => (paper.open = true);
window.addEventListener("hashchange", expand);
expand();
for (const project of document.querySelectorAll(".project")) {
  project.onpointermove = (event) => {
    const box = project.getBoundingClientRect();
    project.style.setProperty("--x", event.clientX - box.left + "px");
    project.style.setProperty("--y", event.clientY - box.top + "px");
  };
}
