import nock from "nock";
import { boundary, mockAll } from "./fixtures.mjs";

// Preload only in a dedicated CLI subprocess.
nock.disableNetConnect();
Date.now = () => boundary;
mockAll();
