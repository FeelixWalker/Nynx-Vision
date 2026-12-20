export const isPhoneEdition = () => typeof document !== "undefined" && document.documentElement.dataset.edition === "phone";
export const isWebEdition = () => typeof document !== "undefined" && document.documentElement.dataset.edition === "web";
export const phoneSectionAvailable = (id: string) => !["map", "guides", "counter-maker", "supply-overlay"].includes(id);
export const sectionAvailable = (id: string) => isPhoneEdition() ? phoneSectionAvailable(id) : !isWebEdition() || !["map", "guides", "supply-overlay"].includes(id);
