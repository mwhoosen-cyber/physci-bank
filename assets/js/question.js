// question.js - q.html bootstrap (full-page question view, for shared links and search engines)
import { loadIndex, esc } from "./data.js?v=c803ef71";
import { renderQuestion } from "./question-view.js?v=c803ef71";

const root = document.getElementById("qroot");
const u = new URLSearchParams(location.search);
const id = u.get("id") || "";
loadIndex().then((ix) => renderQuestion(root, ix, id, { sub: u.get("sub") }))
  .catch((e) => { root.innerHTML = `<p class="noresults">This question could not be loaded (${esc(e.message)}).</p>`; });
