
import os
import random
import numpy as np
import pandas as pd
import tensorflow as tf
import joblib

from sklearn.model_selection import GroupShuffleSplit
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score

# --------------------------------------------------
# 1. Reproducibility
# --------------------------------------------------

SEED = 42
random.seed(SEED)
np.random.seed(SEED)
tf.random.set_seed(SEED)

# --------------------------------------------------
# 2. Paths
# --------------------------------------------------

project_folder = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

file_path = os.path.join(
    project_folder,
    "Satellite_Data",
    "ML_SATELLITE_CPCB_AQI_MERGED_Dec2025.csv"
)

results_folder = os.path.join(project_folder, "Results")
os.makedirs(results_folder, exist_ok=True)

# --------------------------------------------------
# 3. Load and prepare dataset
# --------------------------------------------------

df = pd.read_csv(file_path)

features = ["HCHO", "NO2"]
target = "Estimated_AQI"
group_column = "Station_ID"

data = df[features + [target, group_column]].copy()

for column in features + [target]:
    data[column] = pd.to_numeric(data[column], errors="coerce")

data = data.replace([np.inf, -np.inf], np.nan)
data = data.dropna(
    subset=features + [target, group_column]
).reset_index(drop=True)

X = data[features].to_numpy(dtype=np.float32)
y = data[target].to_numpy(dtype=np.float32).reshape(-1, 1)
groups = data[group_column].to_numpy()

print("Total usable records:", len(data))
print("Unique stations:", data[group_column].nunique())

# --------------------------------------------------
# 4. Split stations into training and testing groups
# --------------------------------------------------

outer_split = GroupShuffleSplit(
    n_splits=1,
    test_size=0.20,
    random_state=SEED
)

train_val_idx, test_idx = next(
    outer_split.split(X, y, groups)
)

# Split training stations again for validation
inner_split = GroupShuffleSplit(
    n_splits=1,
    test_size=0.20,
    random_state=SEED
)

train_relative_idx, val_relative_idx = next(
    inner_split.split(
        X[train_val_idx],
        y[train_val_idx],
        groups[train_val_idx]
    )
)

train_idx = train_val_idx[train_relative_idx]
val_idx = train_val_idx[val_relative_idx]

# Verify station separation
train_stations = set(groups[train_idx])
val_stations = set(groups[val_idx])
test_stations = set(groups[test_idx])

assert train_stations.isdisjoint(val_stations)
assert train_stations.isdisjoint(test_stations)
assert val_stations.isdisjoint(test_stations)

print("\nStation-wise split:")
print("Training stations:", len(train_stations))
print("Validation stations:", len(val_stations))
print("Testing stations:", len(test_stations))

print("\nRecord counts:")
print("Training records:", len(train_idx))
print("Validation records:", len(val_idx))
print("Testing records:", len(test_idx))

# --------------------------------------------------
# 5. Scale features using training data only
# --------------------------------------------------

x_scaler = StandardScaler()
y_scaler = StandardScaler()

X_train = x_scaler.fit_transform(X[train_idx])
X_val = x_scaler.transform(X[val_idx])
X_test = x_scaler.transform(X[test_idx])

y_train = y_scaler.fit_transform(y[train_idx])
y_val = y_scaler.transform(y[val_idx])

# --------------------------------------------------
# 6. Build neural network
# --------------------------------------------------

model = tf.keras.Sequential([
    tf.keras.layers.Input(shape=(2,)),
    tf.keras.layers.Dense(64, activation="relu"),
    tf.keras.layers.Dense(32, activation="relu"),
    tf.keras.layers.Dense(1, activation="linear")
])

model.compile(
    optimizer=tf.keras.optimizers.Adam(learning_rate=0.001),
    loss="mean_squared_error",
    metrics=["mae"]
)

model.summary()

# --------------------------------------------------
# 7. Train with station-separated validation data
# --------------------------------------------------

early_stopping = tf.keras.callbacks.EarlyStopping(
    monitor="val_loss",
    patience=12,
    restore_best_weights=True
)

history = model.fit(
    X_train,
    y_train,
    validation_data=(X_val, y_val),
    epochs=100,
    batch_size=32,
    callbacks=[early_stopping],
    verbose=1
)

# --------------------------------------------------
# 8. Evaluate on unseen stations
# --------------------------------------------------

predictions_scaled = model.predict(X_test, verbose=0)

y_pred = y_scaler.inverse_transform(
    predictions_scaled
).flatten()

y_actual = y[test_idx].flatten()

mae = mean_absolute_error(y_actual, y_pred)
rmse = np.sqrt(mean_squared_error(y_actual, y_pred))
r2 = r2_score(y_actual, y_pred)

print("\n================================")
print("STATION-WISE DEEP LEARNING RESULTS")
print("================================")
print("Model: Feedforward Neural Network")
print("Input features:", features)
print("Target:", target)
print("Training stations:", len(train_stations))
print("Validation stations:", len(val_stations))
print("Testing stations:", len(test_stations))
print("Testing records:", len(test_idx))
print(f"MAE  : {mae:.4f}")
print(f"RMSE : {rmse:.4f}")
print(f"R2   : {r2:.4f}")

# --------------------------------------------------
# 9. Save separate model and scalers
# --------------------------------------------------

model.save(
    os.path.join(
        results_folder,
        "station_wise_deep_learning_model.keras"
    )
)

joblib.dump(
    x_scaler,
    os.path.join(
        results_folder,
        "station_wise_x_scaler.pkl"
    )
)

joblib.dump(
    y_scaler,
    os.path.join(
        results_folder,
        "station_wise_y_scaler.pkl"
    )
)

# --------------------------------------------------
# 10. Save predictions and metrics
# --------------------------------------------------

prediction_data = data.iloc[test_idx].copy()
prediction_data["Actual_AQI"] = y_actual
prediction_data["Predicted_AQI"] = y_pred

prediction_data.to_csv(
    os.path.join(
        results_folder,
        "station_wise_deep_learning_predictions.csv"
    ),
    index=False
)

pd.DataFrame([{
    "Model": "Feedforward Neural Network",
    "Evaluation": "Station-wise split",
    "Features": "HCHO, NO2",
    "Target": target,
    "Training_Stations": len(train_stations),
    "Validation_Stations": len(val_stations),
    "Testing_Stations": len(test_stations),
    "Testing_Records": len(test_idx),
    "MAE": mae,
    "RMSE": rmse,
    "R2": r2
}]).to_csv(
    os.path.join(
        results_folder,
        "station_wise_deep_learning_metrics.csv"
    ),
    index=False
)

print("\nStation-wise model and results saved successfully!")
