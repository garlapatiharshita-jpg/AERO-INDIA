import os
import pandas as pd

from sklearn.model_selection import GroupShuffleSplit
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import r2_score, mean_absolute_error, mean_squared_error


# Find project folder
project_folder = os.path.dirname(
    os.path.dirname(
        os.path.abspath(__file__)
    )
)

# Load merged dataset
file_path = os.path.join(
    project_folder,
    "Satellite_Data",
    "ML_SATELLITE_CPCB_AQI_MERGED_Dec2025.csv"
)

df = pd.read_csv(file_path)

print("Dataset loaded successfully!")
print("Total records:", len(df))

# Use satellite HCHO and satellite NO2
features = ["HCHO", "NO2"]

# AQI target
target = "Estimated_AQI"

# Keep required columns
model_data = df[
    features + [target, "Station_ID"]
].dropna()

print("Usable records:", len(model_data))
print("Total stations:", model_data["Station_ID"].nunique())

# Prepare data
X = model_data[features]
y = model_data[target]
groups = model_data["Station_ID"]

# Station-wise split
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

print("Training records:", len(X_train))
print("Testing records:", len(X_test))

print(
    "Training stations:",
    groups.iloc[train_idx].nunique()
)

print(
    "Testing stations:",
    groups.iloc[test_idx].nunique()
)

# Train model
model = RandomForestRegressor(
    n_estimators=100,
    random_state=42,
    n_jobs=-1
)

model.fit(X_train, y_train)

# Predict
y_pred = model.predict(X_test)

# Calculate metrics
r2 = r2_score(y_test, y_pred)

mae = mean_absolute_error(
    y_test,
    y_pred
)

rmse = mean_squared_error(
    y_test,
    y_pred
) ** 0.5

# Display results
print("\n================================")
print("STATION-WISE VALIDATION RESULTS")
print("================================")

print(f"R2   : {r2:.4f}")
print(f"MAE  : {mae:.4f}")
print(f"RMSE : {rmse:.4f}")

# Feature importance
print("\nFEATURE IMPORTANCE")

for feature, importance in zip(
    features,
    model.feature_importances_
):
    print(
        f"{feature}: {importance:.4f}"
    )