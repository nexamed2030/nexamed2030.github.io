/* NEXAMED — where each question bank came from.
   One record per bank. The name in `source` is what the site prints above the
   questions and next to the bank wherever it is listed, so changing a bank's
   source is a one-line change here and nothing in the pages.
   A page opts in by carrying data-bank="<key>" on its <html> element; every
   question on that page then carries the same source label on its card. */
window.NEXAMED_BANKS = {
  tropical: {
    name: "Tropical Medicine MCQs",
    source: "NEXAMED MCQ",
    count: 236,
    href: "/tropical-quiz/nexamed/"
  },
  wagdy: {
    name: "Tropical end-of-module MCQs",
    source: "Dr. Moustafa Wagdy",
    count: 149,
    href: "/tropical-quiz/wagdy/"
  },
  end: {
    name: "Tropical Medicine · End Question Bank",
    source: "Tropical Medicine · End Question Bank",
    count: 138,
    href: "/tropical-quiz/end/"
  }
};

(function () {
  "use strict";

  var banks = window.NEXAMED_BANKS || {};

  /* the bank this page is showing, from <html data-bank="..."> */
  function pageBankKey() {
    var el = document.documentElement;
    return (el && el.getAttribute("data-bank")) || "";
  }

  /* the questions on this page take the bank's source as their own label, so
     the card's source line reads the same name as the bank does */
  function labelQuestions() {
    var key = pageBankKey();
    var bank = key && banks[key];
    if (!bank || !bank.source) return;
    var list = Array.isArray(window.QUIZ_QUESTIONS) ? window.QUIZ_QUESTIONS : [];
    for (var i = 0; i < list.length; i++) {
      if (list[i] && !list[i].sourceLabel) list[i].sourceLabel = bank.source;
    }
  }

  function fillLabels() {
    var nodes = document.querySelectorAll("[data-bank-source],[data-bank-name],[data-bank-count]");
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      var key = el.getAttribute("data-bank-source") || el.getAttribute("data-bank-name") || el.getAttribute("data-bank-count");
      var bank = key && banks[key];
      if (!bank) continue;
      if (el.hasAttribute("data-bank-source") && bank.source) el.textContent = bank.source;
      if (el.hasAttribute("data-bank-name") && bank.name) el.textContent = bank.name;
      if (el.hasAttribute("data-bank-count") && bank.count) el.textContent = String(bank.count);
    }
  }

  labelQuestions();
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", fillLabels);
  } else {
    fillLabels();
  }
})();
