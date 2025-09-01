// Grabs
const searchInput = document.getElementById("search");
const facultyInput = document.getElementById("faculty-input");
const facultyList = document.getElementById("faculty-list");
const cardContainer = document.getElementById("card-container");
const downloadHeader = document.getElementById("dynamic-header");
const footerText = document.getElementById("footer-text");
const noResultsMessage = document.getElementById("no-results");
const prevButton = document.getElementById("prev");
const nextButton = document.getElementById("next");
const paginationControls = document.getElementById("pagination-controls");

// NEW: selects
const buildingSelect = document.getElementById("building-select");
const floorSelect = document.getElementById("floor-select");

const rowsPerPage = 20;
let allData = [];
let filteredData = [];
let currentPage = 1;

// Load faculty.json
fetch("faculty.json")
  .then(response => {
    if (!response.ok) throw new Error("Failed to fetch faculty.json");
    return response.json();
  })
  .then(data => {
    allData = data;
    populateFacultyList(allData);
    filterAndDisplayData();
  })
  .catch(error => {
    console.error("Error fetching data:", error);
  });

function populateFacultyList(data) {
  const facultyNames = [...new Set(data.map(item => item["Faculty Name"]).filter(Boolean))];
  facultyNames.sort();
  facultyNames.forEach(faculty => {
    const option = document.createElement("option");
    option.value = faculty;
    facultyList.appendChild(option);
  });
}

/**
 * Parse building & floor from Room No
 * Rules (from user):
 * - Annex 9: starts with '9' (e.g., 9208B -> 2nd floor, 9410E -> 4th, 9508F -> 5th)
 * - D Building: starts with 'D' (DN/DS/DE codes -> use first digit of the two after the letters)
 *   - DNG** or DNGA** -> Ground (0)
 */
function parseBuildingAndFloor(roomRaw) {
  if (!roomRaw) return { building: null, floor: null };
  const room = String(roomRaw).trim().toUpperCase();

  // Annex 9: starts with '9'
  if (/^9/.test(room)) {
    // First digit after the leading 9 indicates floor (e.g., 92xx -> 2nd, 93xx -> 3rd)
    const m = room.match(/^9([1-9])/);
    const floor = m ? Number(m[1]) : null;
    return { building: "Annex 9", floor };
  }

  // D Building
  if (/^D/.test(room)) {
    // Ground patterns
    if (/^DNG[A-Z0-9]*/.test(room) || /^DNGA[A-Z0-9]*/.test(room)) {
      return { building: "D Building", floor: 0 }; // Ground
    }

    // DN / DS / DE -> take first digit after optional leading 0 in the two-digit floor code
    // Examples: DN0513 -> 05 => 5, DS0201A -> 02 => 2, DE0702C -> 07 => 7, DN0913 -> 09 => 9
    const m = room.match(/^D(N|S|E)0?([1-9])/);
    if (m) {
      const floor = Number(m[2]);
      return { building: "D Building", floor };
    }

    // Fallback: find any digit 1-9 as a guess for floor
    const any = room.match(/([1-9])/);
    return { building: "D Building", floor: any ? Number(any[1]) : null };
  }

  // Unknown/others
  return { building: null, floor: null };
}

// When building changes, set floors
buildingSelect.addEventListener("change", () => {
  const b = buildingSelect.value;
  floorSelect.innerHTML = `<option value="">Select Floor</option>`;
  floorSelect.disabled = !b;

  if (!b) {
    filterAndDisplayData();
    return;
  }

  // According to requirement:
  // Annex 9 -> 1st to 5th
  // D Building -> 1st to 9th
  const maxFloor = b === "Annex 9" ? 5 : 9;
  for (let i = 1; i <= maxFloor; i++) {
    const opt = document.createElement("option");
    opt.value = String(i);
    opt.textContent = `${i}${getOrdinalSuffix(i)} Floor`;
    floorSelect.appendChild(opt);
  }
  filterAndDisplayData();
});

floorSelect.addEventListener("change", filterAndDisplayData);

function getOrdinalSuffix(n) {
  if (n > 3 && n < 21) return "th";
  const r = n % 10;
  if (r === 1) return "st";
  if (r === 2) return "nd";
  if (r === 3) return "rd";
  return "th";
}

function filterAndDisplayData() {
  const faculty = facultyInput.value.trim().toLowerCase();
  const query = searchInput.value.trim().toLowerCase();
  const selectedBuilding = buildingSelect.value; // "" | "Annex 9" | "D Building"
  const selectedFloor = floorSelect.value ? Number(floorSelect.value) : null;

  downloadHeader.textContent = faculty ? `[${facultyInput.value}]` : "[Faculty Name]";

  filteredData = allData.filter(item => {
    // Faculty name filter
    const nameMatch = !faculty || (item["Faculty Name"] ?? "").toLowerCase().includes(faculty);

    // Free-text filter
    const queryMatch = !query || Object.values(item).some(val =>
      String(val ?? "").toLowerCase().includes(query)
    );

    // Building + floor filter from Room No
    let bfMatch = true;
    if (selectedBuilding || selectedFloor) {
      const { building, floor } = parseBuildingAndFloor(item["Room No"]);
      // If we cannot parse building/floor and user set any of them, exclude
      if (selectedBuilding && building !== selectedBuilding) bfMatch = false;
      if (selectedFloor != null && floor !== selectedFloor) bfMatch = false;

      // Special: Ground (0) entries will not match any selectedFloor 1..9, but will show if floor is not selected
      if (selectedFloor != null && floor == null) bfMatch = false;
    }

    return nameMatch && queryMatch && bfMatch;
  });

  currentPage = 1;
  displayCards(filteredData);
}

function displayCards(data) {
  const start = (currentPage - 1) * rowsPerPage;
  const end = start + rowsPerPage;
  const pageData = data.slice(start, end);

  cardContainer.innerHTML = "";

  if (pageData.length === 0) {
    noResultsMessage.style.display = "block";
    cardContainer.style.display = "none";
    paginationControls.style.display = "none";
  } else {
    noResultsMessage.style.display = "none";
    cardContainer.style.display = "grid";
    paginationControls.style.display = "flex";

    pageData.forEach(item => {
      const card = `
        <div class="card">
          <h3>${item["Faculty Name"] || "TBA Faculty"}</h3>
          <p><strong>Designation:</strong> ${item["Designation"] || "N/A"}</p>
          <p><strong>Room No:</strong> ${item["Room No"] || "N/A"}</p>
          <p><strong>Department:</strong> ${item["Department"] || "N/A"}</p>
          <p><strong>Email:</strong> ${item["Email"] || "N/A"}</p>
        </div>
      `;
      cardContainer.insertAdjacentHTML("beforeend", card);
    });

    prevButton.disabled = currentPage === 1;
    nextButton.disabled = end >= data.length;
  }
}

facultyInput.addEventListener("input", filterAndDisplayData);
searchInput.addEventListener("input", filterAndDisplayData);

prevButton.addEventListener("click", () => {
  if (currentPage > 1) {
    currentPage--;
    displayCards(filteredData);
  }
});

nextButton.addEventListener("click", () => {
  if (currentPage * rowsPerPage < filteredData.length) {
    currentPage++;
    displayCards(filteredData);
  }
});

// Download button
document.getElementById("download-btn").addEventListener("click", () => {
  const downloadArea = document.getElementById("capture-area"); // wrapper
  downloadArea.classList.add("landscape-download");

  function getOrdinalSuffix(day) {
    if (day > 3 && day < 21) return "th";
    switch (day % 10) {
      case 1: return "st";
      case 2: return "nd";
      case 3: return "rd";
      default: return "th";
    }
  }

  const now = new Date();
  const day = now.getDate();
  const month = now.toLocaleString("default", { month: "long" });
  const year = now.getFullYear();
  const formattedDate = `${day}${getOrdinalSuffix(day)} ${month} ${year}`;
  const time = now.toLocaleTimeString();

  footerText.textContent = `Generated from AIUB Unoffical Site, Downloaded on ${formattedDate} at ${time}.`;

  html2canvas(downloadArea, {
    scale: 2,
    useCORS: true,
    allowTaint: true
  }).then(canvas => {
    downloadArea.classList.remove("landscape-download");
    const link = document.createElement("a");
    link.download = "faculty-directory.png";
    link.href = canvas.toDataURL("image/png", 1.0);
    link.click();
  });
});
