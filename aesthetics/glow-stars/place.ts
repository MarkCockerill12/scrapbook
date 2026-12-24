import type { View } from "@/lib/plates";

/** Measured off the model the pictures were taken of. Written by packden.py; don't edit by hand. */
export const VIEW: View = {eye: [-0.58, -1.22, 0.68], rot: [[0.9744, -0.0126, -0.2246], [-0.225, -0.0544, -0.9729], [0.0, 0.9984, -0.0558]], vfov: 61};

/** The brightest value in each layer. */
export const MAX = {night: 0.654, proj: 1.717, tv1: 0.125, tv2: 0.066, lava: 0.39, fairy: 1.059, hand: 1.521};

/** Where things are on the page. */
export const MARK: { lava: [number, number, number, number] } & Record<string, number[] | number[][]> & Record<"tv1" | "tv2" | "handheld" | "window" | "projector" | "mug" | "p_saturn" | "p_moon" | "p_wave" | "p_map" | "p_dino" | "p_ufo", number[][]> = {window: [[468.9, 233.2], [690.0, 248.9], [688.5, 429.9], [464.2, 425.8]], tv2: [[856.5, 527.8], [998.0, 528.5], [999.5, 635.7], [857.0, 632.8]], tv1: [[869.6, 363.0], [1038.6, 359.8], [1040.8, 486.2], [870.2, 486.4]], lava: [731.4, 422.5, 752.8, 468.8], p_saturn: [[346.7, 243.5], [459.0, 250.9], [455.4, 393.4], [341.8, 390.3]], p_moon: [[731.1, 247.8], [810.2, 253.6], [810.3, 356.2], [730.5, 352.9]], p_wave: [[814.1, 246.0], [918.6, 253.8], [919.2, 330.0], [814.2, 324.6]], p_map: [[1225.1, 213.2], [1407.6, 128.4], [1415.2, 293.6], [1229.1, 340.4]], p_dino: [[1418.6, 149.3], [1596.6, 72.5], [1611.3, 317.4], [1427.9, 350.0]], p_ufo: [[1152.7, 216.6], [1225.9, 178.4], [1228.6, 261.1], [1154.6, 289.4]], projector: [[899.4, 725.0], [929.4, 722.8]], mug: [[1013.5, 790.6], [1036.4, 838.0]], handheld: [[768.7, 767.8], [830.3, 751.6], [861.2, 786.9], [798.2, 806.3]]};
