export type PricedItem = {
  price: number;
  discountPrice?: number | null;
  originalPrice?: number | null;
  couponOffer?: { finalPrice: number; originalPrice: number } | null;
};

// What the student pays and what it is struck against. A teacher offer applies itself at
// checkout, so its final price wins over the plain sale price.
export const effectivePricing = (item: PricedItem) => {
  const offer = item.couponOffer;
  if (offer && typeof offer.finalPrice === "number" && offer.finalPrice < offer.originalPrice) {
    return { price: Math.round(offer.finalPrice), listPrice: offer.originalPrice, teacherOffer: true };
  }
  if (typeof item.discountPrice === "number" && item.discountPrice < item.price) {
    return { price: item.discountPrice, listPrice: item.price, teacherOffer: false };
  }
  if (typeof item.originalPrice === "number" && item.originalPrice > item.price) {
    return { price: item.price, listPrice: item.originalPrice, teacherOffer: false };
  }
  return { price: item.price, listPrice: null, teacherOffer: false };
};
