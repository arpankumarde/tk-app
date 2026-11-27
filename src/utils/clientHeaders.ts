import { Dimensions, Platform } from "react-native";
import * as Application from "expo-application";
import * as Device from "expo-device";

/**
 * Headers that tell the server which app, device and OS a request came from.
 * The backend stores them on every order it creates (helpers/orderClientInfo
 * in the Floot project), so send them on each call that can create an order,
 * including WebView pages that create one (pass them as the source headers).
 * The server shape-checks each value and drops anything that does not fit.
 */
let cached: Record<string, string> | null = null;

function deviceTypeName(type: Device.DeviceType | null): string {
  switch (type) {
    case Device.DeviceType.PHONE:
      return "phone";
    case Device.DeviceType.TABLET:
      return "tablet";
    case Device.DeviceType.DESKTOP:
      return "desktop";
    case Device.DeviceType.TV:
      return "tv";
    default:
      return "unknown";
  }
}

function screenSize(): string | null {
  const { width, height, scale } = Dimensions.get("screen");
  const w = Math.round(Math.min(width, height) * scale);
  const h = Math.round(Math.max(width, height) * scale);
  return w > 0 && h > 0 ? `${w}x${h}` : null;
}

export function clientHeaders(): Record<string, string> {
  if (Platform.OS !== "android" && Platform.OS !== "ios") return {};
  if (cached) return cached;

  const headers: Record<string, string> = {
    "X-Client-Platform": Platform.OS,
    "X-Client-Device": deviceTypeName(Device.deviceType),
    // Every checkout here handles both gateways, so the server may answer with
    // whichever admin Settings names (helpers/checkoutGateway in the Floot
    // project). Builds without this header always get PayU.
    "X-Client-Gateways": "payu,cashfree",
  };

  const os = [Device.osName, Device.osVersion].filter(Boolean).join(" ");
  if (os) headers["X-Client-OS"] = os;
  if (Device.osVersion) headers["X-Client-OS-Version"] = Device.osVersion;

  const brand = Device.brand ?? Device.manufacturer;
  if (brand) headers["X-Client-Brand"] = brand;
  if (Device.modelName) headers["X-Client-Model"] = Device.modelName;

  const screen = screenSize();
  if (screen) headers["X-Client-Screen"] = screen;

  const version = Application.nativeApplicationVersion;
  if (version) {
    const build = Application.nativeBuildVersion;
    headers["X-App-Version"] = build ? `${version} (${build})` : version;
  }

  cached = headers;
  return headers;
}
