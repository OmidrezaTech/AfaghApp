import { ApiError, ConnectionError } from "../src/api/client";
import { updateConnectivity } from "../src/core/network";
import { readSnapshot, removeSnapshot, saveSnapshot } from "../src/database/storage";
import { offlineRead } from "../src/offline/read";

jest.mock("../src/database/storage", () => ({
  readSnapshot: jest.fn(), removeSnapshot: jest.fn().mockResolvedValue(undefined), saveSnapshot: jest.fn().mockResolvedValue(undefined),
}));

beforeEach(() => {
  jest.clearAllMocks();
  updateConnectivity(true);
});

test("cold offline read uses the retained snapshot without contacting the server", async () => {
  updateConnectivity(false);
  const snapshot = { value: ["stored"], savedAt: 27, cached: true };
  jest.mocked(readSnapshot).mockResolvedValue(snapshot);
  const load = jest.fn();
  await expect(offlineRead("public", "/api/orders/service-catalog", 100, load)).resolves.toEqual(snapshot);
  expect(load).not.toHaveBeenCalled();
});

test("denied reads remove the old value and never reveal it", async () => {
  const error = new ApiError(403, "denied");
  await expect(offlineRead("account", "/order", 100, async () => { throw error; })).rejects.toBe(error);
  expect(removeSnapshot).toHaveBeenCalledWith("account", "/order");
  expect(readSnapshot).not.toHaveBeenCalled();
});

test("failed requests from an old account never restore its snapshot", async () => {
  const load = async () => { throw new ConnectionError(); };
  await expect(offlineRead("old-account", "/order", 100, load, () => false)).rejects.toBeInstanceOf(ConnectionError);
  expect(readSnapshot).not.toHaveBeenCalled();
});

test("online response is intact while only its approved projection is persisted", async () => {
  const resource = { id: 1, note: "private" };
  const result = await offlineRead("account", "/order", 100, async () => resource, () => true,
    ({ id }) => ({ id, note: "" }));
  expect(result.value).toEqual(resource);
  expect(saveSnapshot).toHaveBeenCalledWith("account", "/order", {
    value: { id: 1, note: "" }, cached: false, savedAt: expect.any(Number),
  }, 100, expect.any(Function));
});
