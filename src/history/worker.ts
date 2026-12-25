import { processJob } from "./analyze";
self.onmessage = (e) => self.postMessage(processJob(e.data));
