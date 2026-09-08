import React, { useEffect, useState } from "react";
import { Chart, type AxisOptions } from "react-charts";
import { Spinner } from "../ui/spinner";

import { get_connection_host } from "@/scripts/station_connection.js";

type SensorData = {
  time: Date;
  reading: number;
};

type SensorReading = {
  timestamp: string;
  value: number;
};

type AreaChartProps = {
  sensor: string;
};

function isSensorReading(value: unknown): value is SensorReading {
  return (
    typeof value === "object" &&
    value !== null &&
    "timestamp" in value &&
    typeof value.timestamp === "string" &&
    "value" in value &&
    typeof value.value === "number"
  );
}

export default function SensorHistory({ sensor }: AreaChartProps) {
  const [graphData, setGraphData] = useState<SensorData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function downloadData() {
      try {
        const host = await get_connection_host();
        if (!host) {
          throw new Error("Unable to connect to the weather station.");
        }

        const url = new URL(`/export/${encodeURIComponent(sensor)}`, host);
        url.searchParams.set("hours", "1");

        const response = await fetch(url, {
          credentials: "include",
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(`History request failed with status ${response.status}.`);
        }

        const readings: unknown = await response.json();
        if (!Array.isArray(readings) || !readings.every(isSensorReading)) {
          throw new Error("Sensor history response has an invalid format.");
        }

        const points = readings.map(({ timestamp, value }) => ({
          time: new Date(timestamp),
          reading: value,
        }));
        if (points.some(({ time }) => Number.isNaN(time.getTime()))) {
          throw new Error("Sensor history contains an invalid timestamp.");
        }

        if (active) {
          setGraphData(points);
        }
      } catch (error) {
        if (active) {
          setErrorMessage(error instanceof Error ? error.message : "Unable to load sensor data.");
          console.error("Could not load sensor history:", error);
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    void downloadData();

    return () => {
      active = false;
      controller.abort();
    };
  }, [sensor]);

  const data = React.useMemo(
    () => [
      {
        label: sensor,
        data: graphData,
      },
    ],
    [graphData, sensor],
  );

  const primaryAxis = React.useMemo(
    (): AxisOptions<SensorData> => ({
      getValue: (datum) => datum.time,
      scaleType: "time",
      formatters: {
        scale: (value) =>
          value instanceof Date
            ? value.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
            : "",
      },
    }),
    [],
  );

  const secondaryAxes = React.useMemo(
    (): AxisOptions<SensorData>[] => [
      {
        getValue: (datum) => datum.reading,
        scaleType: "linear",
        elementType: "area",
      },
    ],
    [],
  );

  return (
    <section className="mx-auto my-6 w-full max-w-3xl">
      {isLoading ? (
        <p role="status"><Spinner className="inline size-5" role="status" /> Fetching data...</p>
      ) : errorMessage ? (
        <p role="alert">Unable to load sensor history: {errorMessage}</p>
      ) : graphData.length === 0 ? (
        <p>No data recorded in the last hour.</p>
      ) : (
        <div className="h-72 w-full">
          <Chart
            options={{
              data,
              primaryAxis,
              secondaryAxes,
              defaultColors: ["#0284c7"],
              getSeriesStyle: () => ({
                area: { fill: "#38bdf8", opacity: 0.35 },
                line: { stroke: "#0369a1", strokeWidth: 2 },
              }),
            }}
          />
        </div>
      )}
    </section>
  );
}
