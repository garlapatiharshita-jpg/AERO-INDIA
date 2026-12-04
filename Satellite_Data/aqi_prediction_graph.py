import os
import pandas as pd
import matplotlib.pyplot as plt

# --------------------------------------------------
# Find project folder
# --------------------------------------------------

project_folder = os.path.dirname(
    os.path.dirname(
        os.path.abspath(__file__)
    )
)

# --------------------------------------------------
# Load final prediction file
# --------------------------------------------------

file_path = os.path.join(
    project_folder,
    "Satellite_Data",
    "FINAL_AQI_PREDICTIONS_Dec2025.csv"
)

df = pd.read_csv(file_path)

# --------------------------------------------------
# Check required columns
# --------------------------------------------------

required_columns = [
    "Actual_AQI",
    "Predicted_AQI"
]

for column in required_columns:
    if column not in df.columns:
        raise ValueError(
            f"Required column not found: {column}"
        )

# Remove missing values
df = df.dropna(
    subset=["Actual_AQI", "Predicted_AQI"]
)

# --------------------------------------------------
# Create Actual vs Predicted graph
# --------------------------------------------------

plt.figure(figsize=(10, 6))

plt.scatter(
    df["Actual_AQI"],
    df["Predicted_AQI"],
    alpha=0.6
)

# Perfect prediction line
minimum = min(
    df["Actual_AQI"].min(),
    df["Predicted_AQI"].min()
)

maximum = max(
    df["Actual_AQI"].max(),
    df["Predicted_AQI"].max()
)

plt.plot(
    [minimum, maximum],
    [minimum, maximum],
    linestyle="--"
)

plt.xlabel("Actual AQI")
plt.ylabel("Predicted AQI")
plt.title("Actual vs Predicted AQI")

plt.tight_layout()

# --------------------------------------------------
# Save graph
# --------------------------------------------------

output_file = os.path.join(
    project_folder,
    "Satellite_Data",
    "Actual_vs_Predicted_AQI.png"
)

plt.savefig(
    output_file,
    dpi=300,
    bbox_inches="tight"
)

plt.show()

print("Graph created successfully!")
print("Saved to:")
print(output_file)