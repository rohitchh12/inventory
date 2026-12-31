export {
  formatDateTimeDisplay,
  formatMinutes,
  toLocalDateTimeInput,
} from "./operators.js";

// Supervisor's exact Manual Work processes (Required when Manual Work is selected)
export const METAL_MANUAL_PROCESSES = [
  "Cutting",
  "Cladding",
  "Casting",
  "Painting",
  "Grinding",
  "Fitting",
  "Outsource"
];

// Suggested processes per machine (Optional when a Machine is selected; users can also type custom or leave blank)
export const METAL_MACHINE_PROCESSES = {
  Drill: [
    "Hole Drilling",
    "Tapping / Threading",
    "Countersinking",
    "Reaming",
    "Boring",
  ],
  "Buffing / Polishing": [
    "Mirror Buffing",
    "Satin / Hairline Brushing",
    "Matte Finish Polishing",
    "Final Shine / Touch-up",
  ],
  "Kharad Machine": [
    "Turning",
    "Facing",
    "Threading",
    "Grooving / Parting",
    "Taper Turning",
    "Knurling",
  ],
  Welding: [
    "Tack Welding",
    "Full Seam Welding",
    "Frame Assembly Welding",
    "Spot Welding",
    "Rework / Filling",
  ],
};

export function getSuggestedProcesses(workMode, machineName) {
  if (workMode === "Manual") {
    return METAL_MANUAL_PROCESSES;
  }
  if (!machineName) return [];

  const exactKey = Object.keys(METAL_MACHINE_PROCESSES).find(
    (k) => k.toLowerCase() === machineName.trim().toLowerCase()
  );
  return exactKey ? METAL_MACHINE_PROCESSES[exactKey] : [];
}