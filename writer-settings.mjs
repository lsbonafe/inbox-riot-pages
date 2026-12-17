import { selectMaterials } from "./material-settings.mjs";
import { selectGlassOptics } from "./glass-optics.mjs";
import { validateObservers } from "./observer-score.mjs";
import { validateEyes } from "./eye-settings.mjs";
import { validateRoomDesign } from "./room-design.mjs";
import { validateSpace } from "./writer-space.mjs";
import { validateNeck } from "./writer-gaze.mjs";
import { validateCeiling } from "./ceiling-layout.mjs";
import { validateMachinery } from "./suspension-machinery.mjs";

export function validateWriterSettings(settings) {
  if (
    !Number.isInteger(settings?.gazeDwellMs) ||
    settings.gazeDwellMs < 100 ||
    settings.gazeDwellMs > 2000
  )
    throw Error("Invalid writer gaze dwell");
  validateSpace(settings);
  validateRoomDesign(settings.design);
  validateEyes(settings.eyes);
  validateObservers(settings.observers);
  validateNeck(settings.neck);
  validateCeiling(settings.ceiling);
  validateMachinery(settings.machinery);
  return settings;
}

export function compareWriterSettings(settings, href) {
  const query = new URL(href).searchParams;
  const design = { ...settings.design, glass: { ...settings.design.glass } };
  design.materials = selectMaterials(design.materials, query.get("materials"));
  design.glass.optics = selectGlassOptics(
    design.glass.optics,
    query.get("glass"),
  );
  return { ...settings, design };
}
