# Surface AQI & HCHO Hotspot Dashboard

## Project Overview

This project presents an interactive dashboard for visualizing surface air quality and identifying HCHO hotspots over India.

## Features

- Interactive India map
- AQI station visualization
- AQI category classification
- State-wise filtering
- Date-wise filtering
- HCHO hotspot visualization
- HCHO hotspot information table
- AQI summary statistics

## Data Used

### AQI Data
`QGIS_Surface_AQI_Dec2025.csv`

Columns include:
- Date
- Station_ID
- State
- City
- Station_Name
- Latitude
- Longitude
- Estimated_AQI

### HCHO Hotspot Data
`HCHO_Hotspots.csv`

Columns include:
- Station_ID
- State
- City
- Station_Name
- Latitude
- Longitude
- HCHO_Mean
- HCHO_Max
- HCHO_Hotspot_Days
- Hotspot_Percentage

## Technologies Used

- Python
- Streamlit
- Pandas
- Folium
- Streamlit-Folium

## How to Run

```bash
python -m streamlit run app.py