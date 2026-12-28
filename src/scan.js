import { createWorker } from "tesseract.js";
import workerPath from "tesseract.js/dist/worker.min.js?url";
import corePath from "tesseract.js-core/tesseract-core-lstm.wasm.js?url";
import { readLabel } from "./food";

export async function scan(file) {
  const worker = await createWorker("eng", 1, {
    workerPath,
    corePath,
    langPath: location.origin + "/ocr",
  });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: "6" });
    const result = await worker.recognize(file);
    return readLabel(result.data.text);
  } finally {
    await worker.terminate();
  }
}
