// which feeder (and strip guide) belongs to which press: worked out once on the plant as it was drawn, so it still holds after they were moved
import { buildCoils } from "../../model-line/coilLine";
import DATA from "../../model-line/playData.json";
import { BASE_ID } from "../../model-line/plantLayout";
import { buildLines, type PlayData } from "../../model-line/robotLine";

const M = [...BASE_ID.values()].filter((m) => m.file); // no props
const data = DATA as unknown as PlayData;
/** machine numbers, the press last */
export const COIL_GROUPS: string[][] = buildCoils(M, data, buildLines(M, data)).map((l) => [...l.coil!.feeders, l.presses[0].i].map((i) => M[i].id));
