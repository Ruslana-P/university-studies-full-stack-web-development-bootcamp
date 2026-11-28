// The rating slider and its "7/10" label live in the form.
// Keep the label in step with the thumb while it moves.
const rating = document.querySelector("[data-rating]");
const ratingValue = document.querySelector("[data-rating-value]");

if (rating && ratingValue) {
  const showRating = () => {
    ratingValue.textContent = `${rating.value}/10`;
  };
  rating.addEventListener("input", showRating);
  showRating();
}

// A missing Open Library cover should leave a blank block, not a broken icon.
document.querySelectorAll("img.cover").forEach((img) => {
  img.addEventListener("error", () => {
    const blank = document.createElement("span");
    blank.className = img.className.replace("cover", "cover missing");
    blank.setAttribute("aria-hidden", "true");
    img.replaceWith(blank);
  });
});
