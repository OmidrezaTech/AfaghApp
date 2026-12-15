import { fireEvent, render, screen } from "@testing-library/react-native";
import { Action, State } from "../src/ui/native";

jest.mock("expo-haptics", () => ({ selectionAsync: jest.fn().mockResolvedValue(undefined) }));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));

test("disabled financial action cannot trigger its callback", () => {
  const action = jest.fn();
  render(<Action label="پرداخت از کیف پول" onPress={action} disabled />);
  const button = screen.getByRole("button", { name: "پرداخت از کیف پول", disabled: true });
  fireEvent.press(button);
  expect(action).not.toHaveBeenCalled();
});

test("retry state offers an accessible retry action", () => {
  const retry = jest.fn();
  render(<State title="خطای ارتباط" retry={retry} />);
  expect(screen.getByRole("header", { name: "خطای ارتباط" })).toBeTruthy();
  fireEvent.press(screen.getByRole("button", { name: "تلاش دوباره" }));
  expect(retry).toHaveBeenCalledTimes(1);
});
