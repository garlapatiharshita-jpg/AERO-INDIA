import os
import pandas as pd
from sklearn.model_selection import GroupShuffleSplit
from sklearn.ensemble import RandomForestRegressor

# --------------------------------------------------
# Find project folder
# --------------------------------------------------

project_folder = os.path.dirname(
    os.path.dirname(
        os.path.abspath(__file__)
    )
)

# --------------------------------------------------
# Load merged dataset
# --------------------------------------------------

file_path = os.path.join(
    project_folder,
    "Satellite_Data",
    "ML_SATELLITE_CPCB_AQI_MERGED_Dec2025.csv"
)

df = pd.read_csv(file_path)

# --------------------------------------------------
# Prepare data
# --------------------------------------------------

features = ["HCHO", "NO2"]
target = "Estimated_AQI"

model_data = df[
    ["Date", "Station_ID", "HCHO", "NO2", "Estimated_AQI"]
].dropna()

X = model_data[features]
y = model_data[target]
groups = model_data["Station_ID"]

# --------------------------------------------------
# Station-wise split
# --------------------------------------------------

splitter = GroupShuffleSplit(
    n_splits=1,
    test_size=0.20,
    random_state=42
)

train_idx, test_idx = next(
    splitter.split(X, y, groups=groups)
)

X_train = X.iloc[train_idx]
X_test = X.iloc[test_idx]

y_train = y.iloc[train_idx]
y_test = y.iloc[test_idx]

test_data = model_data.iloc[test_idx].copy()

# --------------------------------------------------
# Train model
# --------------------------------------------------

model = RandomForestRegressor(
    n_estimators=100,
    random_state=42,
    n_jobs=-1
)

model.fit(X_train, y_train)

# --------------------------------------------------
# Predict AQI
# --------------------------------------------------

predicted_aqi = model.predict(X_test)

# --------------------------------------------------
# Create final results table
# --------------------------------------------------

results = test_data[
    ["Date", "Station_ID", "HCHO", "NO2", "Estimated_AQI"]
].copy()

results["Predicted_AQI"] = predicted_aqi

results = results.rename(
    columns={
        "Estimated_AQI": "Actual_AQI"
    }
)

# --------------------------------------------------
# Save results
# --------------------------------------------------

output_file = os.path.join(
    project_folder,
    "Satellite_Data",
    "FINAL_AQI_PREDICTIONS_Dec2025.csv"
)

results.to_csv(
    output_file,
    index=False
)

print("Final prediction file created successfully!")
print("Rows:", len(results))
print("Saved to:")
print(output_file)

print("\nFirst 5 predictions:")
print(results.head())