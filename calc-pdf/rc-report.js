import { citeOf, formatStep, overallWord, pdfFilename, statusWord } from "./format.js";

function groupSteps(steps) {
  const order = [];
  const map = new Map();
  for (const step of steps || []) {
    const name = step.group || "Calculation";
    if (!map.has(name)) {
      map.set(name, []);
      order.push(name);
    }
    map.get(name).push(step);
  }
  return order.map((name) => [name, map.get(name)]);
}

/**
 * Letter a reinforced-concrete calculation from the steps and checks the app already produced.
 * Incomplete or failed checks keep that wording. A passing check is O.K.
 */
export function buildRcSheet({
  appId,
  title,
  memberMark = "",
  designation,
  fields = [],
  dimensions = [],
  diagram = null,
  result,
}) {
  const blocks = [
    { type: "field", label: "Member mark", value: memberMark || "—", plain: !memberMark },
  ];
  if (dimensions.length || diagram) {
    blocks.push({ type: "props", items: dimensions, diagram });
  }
  for (const field of fields) {
    if (!field || field.value == null || field.value === "") continue;
    const value = field.unit ? `${field.value} ${field.unit}` : String(field.value);
    blocks.push({ type: "field", label: field.label, value, cite: field.cite || "" });
  }
  blocks.push({ type: "field", label: "Result", value: overallWord(result) });

  const sections = [{ heading: "Design Data", blocks }];
  for (const [name, steps] of groupSteps(result?.steps)) {
    const stepBlocks = [];
    for (const step of steps) {
      stepBlocks.push({
        type: "equation",
        lhs: step.symbol,
        rhs: formatStep(step),
        unit: step.unit || "",
        cite: citeOf(step.clause),
      });
      if (step.detail) stepBlocks.push({ type: "detail", text: step.detail });
    }
    sections.push({ heading: name, blocks: stepBlocks });
  }

  if (result?.checks?.length) {
    sections.push({
      heading: "Limit checks",
      blocks: result.checks.map((check) => ({
        type: "paragraph",
        text: check.detail || check.label || "Check",
        cite: citeOf(check.clause),
        status: statusWord(check),
      })),
    });
  }

  if (result?.notes?.length) {
    sections.push({
      heading: "Not checked in this version",
      blocks: result.notes.filter((note) => note?.text).map((note) => ({
        type: "paragraph",
        text: note.text,
        cite: citeOf(note.clause),
      })),
    });
  }

  const fileKey = memberMark || designation || appId;
  return {
    appId,
    title,
    memberMark,
    filename: pdfFilename(appId, fileKey),
    sections,
  };
}
