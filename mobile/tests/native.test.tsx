import { fireEvent, render, screen } from "@testing-library/react-native";
import { Action, Copy, Field, SearchField, State } from "../src/ui/native";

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

test("Persian labels use Android paragraph start while inputs keep physical alignment", () => {
  render(<>
    <Copy variant="title">به آفاق خوش آمدید</Copy>
    <Field label="نام" />
    <Field label="شماره همراه" ltr />
    <SearchField label="جستجو در درخواست‌ها" value="" onChangeText={() => undefined} />
  </>);

  expect(screen.getByText("به آفاق خوش آمدید")).toHaveStyle({ direction: "rtl", textAlign: "left" });
  expect(screen.getByText("نام")).toHaveStyle({ direction: "rtl", textAlign: "left" });
  expect(screen.getByLabelText("نام")).toHaveStyle({ direction: "rtl", textAlign: "right" });
  expect(screen.getByLabelText("جستجو در درخواست‌ها")).toHaveStyle({ direction: "rtl", textAlign: "right" });
  expect(screen.getByLabelText("شماره همراه")).toHaveStyle({ direction: "ltr", textAlign: "left" });
});
