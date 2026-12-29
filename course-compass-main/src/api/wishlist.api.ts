import API from "./client";

// One shared lookup of the logged-in user's wishlisted course ids, so a list
// of cards makes a single request instead of one per card.
let idsCache: { token: string | null; promise: Promise<Set<string>> } | null = null;

const invalidateIds = () => {
  idsCache = null;
};

export const wishlistApi = {
  getWishlist: () => API.get("/wishlist"),

  getWishlistIds: (): Promise<Set<string>> => {
    const token = localStorage.getItem("lms_token");
    if (!idsCache || idsCache.token !== token) {
      const promise = API.get("/wishlist")
        .then((res) => new Set<string>((res.data?.data || []).map((c: { id: string }) => c.id)))
        .catch(() => {
          invalidateIds();
          return new Set<string>();
        });
      idsCache = { token, promise };
    }
    return idsCache.promise;
  },

  addToWishlist: (courseId: string) =>
    API.post("/wishlist", { courseId }).then((res) => {
      invalidateIds();
      return res;
    }),

  removeFromWishlist: (courseId: string) =>
    API.delete(`/wishlist/${courseId}`).then((res) => {
      invalidateIds();
      return res;
    }),
};