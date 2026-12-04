
import streamlit as st
import pandas as pd
import folium
from streamlit_folium import st_folium

# -------------------------------------------------
# Page setup
# -------------------------------------------------
st.set_page_config(
    page_title="Surface AQI & HCHO Hotspot Dashboard",
    page_icon="🌍",
    layout="wide"
)

# -------------------------------------------------
# File paths
# -------------------------------------------------
AQI_FILE = "Dashboard/data/QGIS_Surface_AQI_Dec2025.csv"
HCHO_FILE = "Dashboard/data/HCHO_Hotspots.csv"

# -------------------------------------------------
# Load data
# -------------------------------------------------
@st.cache_data
def load_data():
    aqi = pd.read_csv(AQI_FILE)
    hcho = pd.read_csv(HCHO_FILE)

    # Check required columns
    required_aqi = [
        "Station_ID", "Date", "State", "City",
        "Station_Name", "Latitude", "Longitude",
        "Estimated_AQI"
    ]

    required_hcho = [
        "Station_ID", "State", "City", "Station_Name",
        "Latitude", "Longitude", "HCHO_Mean",
        "HCHO_Max", "HCHO_Hotspot_Days",
        "Hotspot_Percentage"
    ]

    missing_aqi = [
        col for col in required_aqi if col not in aqi.columns
    ]
    missing_hcho = [
        col for col in required_hcho if col not in hcho.columns
    ]

    if missing_aqi:
        raise ValueError(f"Missing AQI columns: {missing_aqi}")

    if missing_hcho:
        raise ValueError(f"Missing HCHO columns: {missing_hcho}")

    # Convert dates
    aqi["Date"] = pd.to_datetime(
        aqi["Date"], errors="coerce"
    )

    # Convert AQI numeric columns
    for col in ["Latitude", "Longitude", "Estimated_AQI"]:
        aqi[col] = pd.to_numeric(
            aqi[col], errors="coerce"
        )

    # Convert HCHO numeric columns
    numeric_hcho = [
        "Latitude", "Longitude", "AQI_Mean",
        "AQI_Max", "HCHO_Mean", "HCHO_Max",
        "HCHO_Hotspot_Days", "Hotspot_Percentage"
    ]

    for col in numeric_hcho:
        if col in hcho.columns:
            hcho[col] = pd.to_numeric(
                hcho[col], errors="coerce"
            )

    return aqi, hcho


try:
    aqi, hcho = load_data()
except Exception as e:
    st.error(f"Unable to load dashboard data: {e}")
    st.stop()

# -------------------------------------------------
# Title
# -------------------------------------------------
st.title("🌍 Surface AQI & HCHO Hotspot Dashboard")

st.write(
    "Interactive visualization of surface AQI observations "
    "and identified HCHO hotspot stations over India."
)

# -------------------------------------------------
# Sidebar filters
# -------------------------------------------------
st.sidebar.header("Filters")

states = sorted(
    aqi["State"].dropna().astype(str).unique()
)

selected_state = st.sidebar.selectbox(
    "Select State",
    ["All"] + states
)

valid_dates = sorted(
    aqi["Date"].dropna().dt.date.unique()
)

selected_date = st.sidebar.selectbox(
    "Select Date",
    ["All"] + list(valid_dates)
)

# -------------------------------------------------
# Apply AQI filters
# -------------------------------------------------
filtered_aqi = aqi.copy()

if selected_state != "All":
    filtered_aqi = filtered_aqi[
        filtered_aqi["State"].astype(str) == selected_state
    ]

if selected_date != "All":
    filtered_aqi = filtered_aqi[
        filtered_aqi["Date"].dt.date == selected_date
    ]

# -------------------------------------------------
# Apply HCHO state filter
# -------------------------------------------------
filtered_hcho = hcho.copy()

if selected_state != "All":
    filtered_hcho = filtered_hcho[
        filtered_hcho["State"].astype(str).str.lower()
        == selected_state.lower()
    ]

# -------------------------------------------------
# AQI category function
# -------------------------------------------------
def aqi_category(value):
    if pd.isna(value):
        return "Unknown"
    elif value <= 50:
        return "Good"
    elif value <= 100:
        return "Satisfactory"
    elif value <= 200:
        return "Moderate"
    elif value <= 300:
        return "Poor"
    elif value <= 400:
        return "Very Poor"
    else:
        return "Severe"


# -------------------------------------------------
# AQI color function
# -------------------------------------------------
def aqi_color(value):
    if pd.isna(value):
        return "gray"
    elif value <= 50:
        return "green"
    elif value <= 100:
        return "lightgreen"
    elif value <= 200:
        return "orange"
    elif value <= 300:
        return "red"
    elif value <= 400:
        return "darkred"
    else:
        return "purple"


# -------------------------------------------------
# Summary metrics
# -------------------------------------------------
col1, col2, col3, col4 = st.columns(4)

# Count unique AQI stations, not total observations
with col1:
    aqi_station_count = filtered_aqi["Station_ID"].nunique()

    st.metric(
        "AQI Stations",
        aqi_station_count
    )

with col2:
    average_aqi = filtered_aqi["Estimated_AQI"].mean()

    st.metric(
        "Average AQI",
        f"{average_aqi:.2f}" if pd.notna(average_aqi) else "N/A"
    )

with col3:
    maximum_aqi = filtered_aqi["Estimated_AQI"].max()

    st.metric(
        "Maximum AQI",
        f"{maximum_aqi:.2f}" if pd.notna(maximum_aqi) else "N/A"
    )

with col4:
    hcho_station_count = filtered_hcho["Station_ID"].nunique()

    st.metric(
        "HCHO Hotspots",
        hcho_station_count
    )

# -------------------------------------------------
# AQI Category Summary
# -------------------------------------------------
filtered_aqi = filtered_aqi.copy()

filtered_aqi["Category"] = (
    filtered_aqi["Estimated_AQI"].apply(aqi_category)
)

category_counts = (
    filtered_aqi["Category"]
    .value_counts()
    .reindex(
        [
            "Good",
            "Satisfactory",
            "Moderate",
            "Poor",
            "Very Poor",
            "Severe"
        ],
        fill_value=0
    )
)

st.subheader("AQI Category Summary")
st.bar_chart(category_counts)

# -------------------------------------------------
# Create India map
# -------------------------------------------------
m = folium.Map(
    location=[22.5, 79.0],
    zoom_start=5,
    tiles="OpenStreetMap"
)

# -------------------------------------------------
# Add AQI stations
# -------------------------------------------------
map_aqi = filtered_aqi.dropna(
    subset=["Latitude", "Longitude", "Estimated_AQI"]
)

for _, row in map_aqi.iterrows():

    aqi_value = row["Estimated_AQI"]
    color = aqi_color(aqi_value)

    station_name = row.get("Station_Name", "Unknown")
    city = row.get("City", "Unknown")
    state = row.get("State", "Unknown")

    popup_text = f"""
    <b>AQI Station</b><br>
    <b>Station:</b> {station_name}<br>
    <b>City:</b> {city}<br>
    <b>State:</b> {state}<br>
    <b>Date:</b> {row['Date'].strftime('%Y-%m-%d')}<br>
    <b>Estimated AQI:</b> {aqi_value:.2f}<br>
    <b>Category:</b> {aqi_category(aqi_value)}
    """

    folium.CircleMarker(
        location=[row["Latitude"], row["Longitude"]],
        radius=5,
        popup=folium.Popup(popup_text, max_width=300),
        tooltip=f"AQI: {aqi_value:.1f}",
        color=color,
        fill=True,
        fill_color=color,
        fill_opacity=0.75,
        weight=1
    ).add_to(m)

# -------------------------------------------------
# Add HCHO hotspots
# -------------------------------------------------
map_hcho = filtered_hcho.dropna(
    subset=["Latitude", "Longitude"]
)

for _, row in map_hcho.iterrows():

    hcho_mean = row.get("HCHO_Mean")
    hcho_max = row.get("HCHO_Max")
    hotspot_days = row.get("HCHO_Hotspot_Days")
    hotspot_percentage = row.get("Hotspot_Percentage")

    def safe_number(value, decimals=2):
        if pd.isna(value):
            return "N/A"
        return f"{value:.{decimals}f}"

    popup_text = f"""
    <b>HCHO Hotspot</b><br>
    <b>Station:</b> {row['Station_Name']}<br>
    <b>City:</b> {row['City']}<br>
    <b>State:</b> {row['State']}<br>
    <b>HCHO Mean:</b> {safe_number(hcho_mean, 8)}<br>
    <b>HCHO Max:</b> {safe_number(hcho_max, 8)}<br>
    <b>Hotspot Days:</b> {safe_number(hotspot_days, 0)}<br>
    <b>Hotspot %:</b> {safe_number(hotspot_percentage, 2)}%
    """

    folium.CircleMarker(
        location=[row["Latitude"], row["Longitude"]],
        radius=9,
        popup=folium.Popup(popup_text, max_width=300),
        tooltip="HCHO Hotspot",
        color="red",
        fill=True,
        fill_color="red",
        fill_opacity=0.85,
        weight=2
    ).add_to(m)

# -------------------------------------------------
# Display map
# -------------------------------------------------
st.subheader("India AQI & HCHO Hotspot Map")

st_folium(
    m,
    width=None,
    height=650
)

# -------------------------------------------------
# AQI category legend
# -------------------------------------------------
st.subheader("AQI Categories")

st.write(
    "🟢 Good (0–50) | "
    "🟩 Satisfactory (51–100) | "
    "🟠 Moderate (101–200) | "
    "🔴 Poor (201–300) | "
    "🟥 Very Poor (301–400) | "
    "🟣 Severe (401–500)"
)

# -------------------------------------------------
# HCHO hotspot table
# -------------------------------------------------
st.subheader("HCHO Hotspot Stations")

display_columns = [
    "Station_ID",
    "State",
    "City",
    "Station_Name",
    "Latitude",
    "Longitude",
    "AQI_Mean",
    "AQI_Max",
    "HCHO_Mean",
    "HCHO_Max",
    "HCHO_Hotspot_Days",
    "Hotspot_Percentage"
]

available_columns = [
    col for col in display_columns
    if col in filtered_hcho.columns
]

st.dataframe(
    filtered_hcho[available_columns],
    width="stretch"
)

# -------------------------------------------------
# Data verification information
# -------------------------------------------------
with st.expander("Dashboard Data Information"):
    st.write(
        f"Total AQI observations after filters: {len(filtered_aqi)}"
    )
    st.write(
        f"Unique AQI stations after filters: "
        f"{filtered_aqi['Station_ID'].nunique()}"
    )
    st.write(
        f"Unique HCHO hotspot stations after filters: "
        f"{filtered_hcho['Station_ID'].nunique()}"
    )
