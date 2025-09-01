// ===============================
// Grabbing DOM elements
// ===============================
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

// Building + Floor dropdowns
const buildingSelect = document.getElementById("building-select");
const floorSelect = document.getElementById("floor-select");

const rowsPerPage = 20;
let allData = [];       // all faculty data (loaded from JSON)
let filteredData = [];  // data after filtering
let currentPage = 1;

// ===============================
// Load faculty.json file (DATA READ)
// ===============================
fetch("faculty.json")
  .then(response => {
    if (!response.ok) throw new Error("Failed to fetch faculty.json");
    return response.json();
  })
  .then(data => {
    allData = data;                      // save JSON data
    populateFacultyList(allData);        // populate datalist with faculty names
    filterAndDisplayData();              // initial render
  })
  .catch(error => {
    console.error("Error fetching data:", error);
  });

// ===============================
// Populate datalist with faculty names
// ===============================
function populateFacultyList(data) {
  const facultyNames = [...new Set(data.map(item => item["Faculty Name"]).filter(Boolean))];
  facultyNames.sort();
  facultyNames.forEach(faculty => {
    const option = document.createElement("option");
    option.value = faculty;
    facultyList.appendChild(option);
  });
}

// ===============================
// Parse building & floor from Room No (FILTER HELPERS)
// ===============================
function parseBuildingAndFloor(roomRaw) {
  if (!roomRaw) return { building: null, floor: null };
  const room = String(roomRaw).trim().toUpperCase();

  // Annex 4: only floors 1–2
  if (/^4/.test(room)) {
    const m = room.match(/^4([1-2])/);
    const floor = m ? Number(m[1]) : null;
    return { building: "Annex 4", floor };
  }

  // Annex 9: floors 2–9 only
  if (/^9/.test(room)) {
    const m = room.match(/^9([2-9])/);
    const floor = m ? Number(m[1]) : null;
    return { building: "Annex 9", floor };
  }

  // D Building
  if (/^D/.test(room)) {
    // Special case: Ground
    if (/^DNG[A-Z0-9]*/.test(room) || /^DNGA[A-Z0-9]*/.test(room)) {
      return { building: "D Building", floor: 0 };
    }

    // Match DN/DS/DE + floor
    const m = room.match(/^D(N|S|E)0?([1-9])/);
    if (m) {
      const floor = Number(m[2]);
      return { building: "D Building", floor };
    }

    // fallback guess
    const any = room.match(/([1-9])/);
    return { building: "D Building", floor: any ? Number(any[1]) : null };
  }

  // Unknown building
  return { building: null, floor: null };
}

// ===============================
// Handle building dropdown change
// ===============================
buildingSelect.addEventListener("change", () => {
  const b = buildingSelect.value;
  floorSelect.innerHTML = `<option value="">Select Floor</option>`;
  floorSelect.disabled = !b;

  if (!b) {
    filterAndDisplayData();
    return;
  }

  // Generate floors for selected building
  if (b === "Annex 4") {
    for (let i = 1; i <= 2; i++) { // only 2 floors
      const opt = document.createElement("option");
      opt.value = String(i);
      opt.textContent = `${i}${getOrdinalSuffix(i)} Floor`;
      floorSelect.appendChild(opt);
    }
  } 
  else if (b === "Annex 9") {
    for (let i = 2; i <= 5; i++) { // start from 2nd floor up to 9
      const opt = document.createElement("option");
      opt.value = String(i);
      opt.textContent = `${i}${getOrdinalSuffix(i)} Floor`;
      floorSelect.appendChild(opt);
    }
  } 
  else if (b === "D Building") {
    // Ground (0) + 1-9
    const ground = document.createElement("option");
    ground.value = "0";
    ground.textContent = "Ground Floor";
    floorSelect.appendChild(ground);

    for (let i = 1; i <= 9; i++) {
      const opt = document.createElement("option");
      opt.value = String(i);
      opt.textContent = `${i}${getOrdinalSuffix(i)} Floor`;
      floorSelect.appendChild(opt);
    }
  }

  filterAndDisplayData();
});

floorSelect.addEventListener("change", filterAndDisplayData);

// Helper: add st/nd/rd/th suffix
function getOrdinalSuffix(n) {
  if (n > 3 && n < 21) return "th";
  const r = n % 10;
  if (r === 1) return "st";
  if (r === 2) return "nd";
  if (r === 3) return "rd";
  return "th";
}

// ===============================
// FILTER main logic
// ===============================
function filterAndDisplayData() {
  const faculty = facultyInput.value.trim().toLowerCase();
  const query = searchInput.value.trim().toLowerCase();
  const selectedBuilding = buildingSelect.value; 
  const selectedFloor = floorSelect.value ? Number(floorSelect.value) : null;

  // Update header
  downloadHeader.textContent = faculty ? `[${facultyInput.value}]` : "[Faculty Name]";

  // Filtering step
  filteredData = allData.filter(item => {
    // 1. Faculty name filter
    const nameMatch = !faculty || (item["Faculty Name"] ?? "").toLowerCase().includes(faculty);

    // 2. Free text filter (designation, department, etc.)
    const queryMatch = !query || Object.values(item).some(val =>
      String(val ?? "").toLowerCase().includes(query)
    );

    // 3. Building + floor filter
    let bfMatch = true;
    if (selectedBuilding || selectedFloor !== null) {
      const { building, floor } = parseBuildingAndFloor(item["Room No"]);
      if (selectedBuilding && building !== selectedBuilding) bfMatch = false;
      if (selectedFloor != null && floor !== selectedFloor) bfMatch = false;
      if (selectedFloor != null && floor == null) bfMatch = false; // exclude if unparseable
    }

    return nameMatch && queryMatch && bfMatch;
  });

  // Reset to page 1 after new filter
  currentPage = 1;
  displayCards(filteredData);
}

// ===============================
// Display paginated results
// ===============================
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

    // Create card for each faculty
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

    // Update pagination buttons
    prevButton.disabled = currentPage === 1;
    nextButton.disabled = end >= data.length;
  }
}

// ===============================
// Event listeners for filters
// ===============================
facultyInput.addEventListener("input", filterAndDisplayData);

// 🔍 Search fixed for PC + Phone
searchInput.addEventListener("input", filterAndDisplayData);
searchInput.addEventListener("keyup", filterAndDisplayData);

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

// ===============================
// Download button (save as image)
// ===============================
document.getElementById("download-btn").addEventListener("click", () => {
  const downloadArea = document.getElementById("capture-area"); 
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
