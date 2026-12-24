import { useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { useRouter } from "expo-router";
import { useCartContext } from "@/context/CartContext";
import { trackBuyClick, trackStorefrontEvent, type StorefrontEntity } from "@/utils/analytics";
import { trackingHeaders } from "@/utils/clientHeaders";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;

type CartItemType = "test" | "course" | "digitalProduct" | "bundle" | "live";

const ENTITY: Record<CartItemType, StorefrontEntity> = {
  test: "mock_test",
  course: "course",
  digitalProduct: "digital_product",
  bundle: "bundle",
  live: "live_test",
};

export const useAddToCart = () => {
  const { token } = useAuth();
  const { refreshCart, addGuestItem, showNotice } = useCartContext();
  const router = useRouter();
  const [adding, setAdding] = useState(false);

  /**
   * `accessPlanId` picks an access plan (null = the main plan). Left out, the
   * server adds the main plan; on an item already in the cart it switches the plan.
   * Signed out, the item goes into the cart kept on this device.
   * `silent` refreshes the cart without its full-screen loading state and is
   * not counted as an add to cart.
   */
  const addToCart = async (
    itemId: number,
    type: CartItemType,
    accessPlanId?: number | null,
    opts?: { silent?: boolean },
  ) => {
    if (!opts?.silent) trackBuyClick(ENTITY[type], itemId, "add", token);
    if (!token && type === "live") {
      router.push("/login" as any);
      return { success: false, message: "Please log in to add items to cart" };
    }
    if (!token) {
      setAdding(true);
      try {
        const result = await addGuestItem({
          kind: type as Exclude<CartItemType, "live">,
          id: itemId,
          ...(accessPlanId !== undefined ? { accessPlanId } : {}),
        });
        if (!result.success) return result;
        if (!opts?.silent) trackStorefrontEvent("add_to_cart", ENTITY[type], itemId, null);
        await refreshCart(opts?.silent);
        return result;
      } finally {
        setAdding(false);
      }
    }

    const idKeyMap: Record<CartItemType, string> = {
      test: "mockTestId",
      course: "courseId",
      digitalProduct: "digitalProductId",
      bundle: "bundleId",
      live: "liveTestId",
    };

    try {
      setAdding(true);
      const reqBody = {
        json: {
          [idKeyMap[type]]: itemId,
          ...(accessPlanId !== undefined ? { accessPlanId } : {}),
        },
      };

      const response = await fetch(`${BASE_URL}/_api/cart/add`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          ...trackingHeaders(),
        },
        credentials: "omit",
        body: JSON.stringify(reqBody),
      });

      const data = await response.json();

      const payload = data.json || data;

      if (!response.ok || payload.error) {
        return {
          success: false,
          message: payload.error || payload.message || "Failed to add to cart",
        };
      }

      if (!opts?.silent) trackStorefrontEvent("add_to_cart", ENTITY[type], itemId, token);
      await refreshCart(opts?.silent);
      // A bundle replaces the items it contains, so the cart says what went.
      if (type === "bundle" && /taken out/i.test(payload.message ?? "")) showNotice(payload.message);

      return {
        success: true,
        message: payload.message || "Added to cart",
      };
    } catch (error) {
      console.error("Error adding to cart:", error);
      return { success: false, message: "Something went wrong" };
    } finally {
      setAdding(false);
    }
  };

  return { addToCart, adding };
};

export default useAddToCart;
