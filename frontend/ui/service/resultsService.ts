import { saveGameResult as saveApiGameResult } from "../api/apiResultsService";
import type { SaveGameResult, SavedGameResult } from "../api/types";

// mock vprašanj strežnik ne pozna, zato se rezultat v tem načinu ne shrani
const useMock = process.env.NEXT_PUBLIC_USE_MOCK_QUESTIONS === "true";

export const saveGameResult = (result: SaveGameResult): Promise<SavedGameResult | null> =>
  useMock ? Promise.resolve(null) : saveApiGameResult(result);