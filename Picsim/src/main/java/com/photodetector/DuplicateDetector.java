package com.photodetector;

import javafx.application.Application;
import javafx.application.Platform;
import javafx.beans.property.SimpleStringProperty;
import javafx.geometry.Insets;
import javafx.geometry.Pos;
import javafx.scene.Scene;
import javafx.scene.canvas.Canvas;
import javafx.scene.canvas.GraphicsContext;
import javafx.scene.chart.BarChart;
import javafx.scene.chart.CategoryAxis;
import javafx.scene.chart.NumberAxis;
import javafx.scene.chart.XYChart;
import javafx.scene.control.*;
import javafx.scene.layout.*;
import javafx.scene.paint.Color;
import javafx.stage.DirectoryChooser;
import javafx.stage.Stage;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.nio.file.*;
import java.nio.file.attribute.BasicFileAttributes;
import java.security.MessageDigest;
import java.sql.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Duplicate Photo Detector - "First Pass" Implementation
 * * Features:
 * - H2 Embedded Database storage
 * - Multithreaded Pipeline (Producer-Consumer)
 * - Visual Vectorization (8x8 Grid + 64-Bin Histogram)
 * - Re-entrant Synchronization (Time/Size check)
 */
public class DuplicateDetector extends Application {

    // --- Configuration ---
    private static final String DB_URL = "jdbc:h2:./photo_db;DB_CLOSE_ON_EXIT=FALSE;AUTO_SERVER=TRUE";
    private static final int THREAD_POOL_SIZE = Runtime.getRuntime().availableProcessors();

    // --- UI Components ---
    private TextArea logArea;
    private TableView<ImageRecord> resultsTable;
    private ProgressBar queueProgress;
    private Label statusLabel;

    // Visualization Panels
    private Canvas vectorGridCanvas;
    private BarChart<String, Number> histogramChart;
    private TextArea infoTabArea;

    // --- State & Concurrency ---
    private final ExecutorService executor = Executors.newFixedThreadPool(THREAD_POOL_SIZE);
    private final BlockingQueue<Path> processingQueue = new LinkedBlockingQueue<>();
    private volatile boolean isScanning = false;
    private final AtomicInteger filesFound = new AtomicInteger(0);
    private final AtomicInteger filesProcessed = new AtomicInteger(0);
    private DatabaseManager dbManager;

    public static void main(String[] args) {
        launch(args);
    }

    @Override
    public void start(Stage primaryStage) {
        dbManager = new DatabaseManager();
        dbManager.init();

        // --- Layout Construction ---
        BorderPane root = new BorderPane();

        // 1. Top Control Panel
        HBox topBar = new HBox(10);
        topBar.setPadding(new Insets(10));
        topBar.setAlignment(Pos.CENTER_LEFT);

        Button btnSelect = new Button("Select Folder");
        Button btnStart = new Button("Start Scan");
        Button btnStop = new Button("Stop");
        btnStop.setDisable(true);

        topBar.getChildren().addAll(btnSelect, btnStart, btnStop);

        // 2. Left Panel: Logs & Progress
        VBox leftPanel = new VBox(10);
        leftPanel.setPadding(new Insets(10));
        leftPanel.setPrefWidth(300);

        logArea = new TextArea();
        logArea.setEditable(false);
        logArea.setWrapText(true);

        statusLabel = new Label("Ready");
        queueProgress = new ProgressBar(0);
        queueProgress.setMaxWidth(Double.MAX_VALUE);

        leftPanel.getChildren().addAll(new Label("Process Log:"), logArea, statusLabel, queueProgress);

        // 3. Center: Results Table
        resultsTable = new TableView<>();
        TableColumn<ImageRecord, String> colFile = new TableColumn<>("File");
        colFile.setCellValueFactory(data -> new SimpleStringProperty(data.getValue().path));

        TableColumn<ImageRecord, String> colStatus = new TableColumn<>("Status");
        colStatus.setCellValueFactory(data -> new SimpleStringProperty(data.getValue().status));

        resultsTable.getColumns().addAll(colFile, colStatus);
        resultsTable.setColumnResizePolicy(TableView.CONSTRAINED_RESIZE_POLICY);

        // 4. Right: Visual Inspector (Tabs)
        TabPane visualizerPane = new TabPane();
        visualizerPane.setPrefWidth(400);

        // Tab A: Info
        Tab tabInfo = new Tab("Info");
        infoTabArea = new TextArea();
        infoTabArea.setEditable(false);
        tabInfo.setContent(infoTabArea);
        tabInfo.setClosable(false);

        // Tab B: 8x8 Grid
        Tab tabGrid = new Tab("8x8 Vector");
        VBox gridBox = new VBox();
        gridBox.setAlignment(Pos.CENTER);
        vectorGridCanvas = new Canvas(300, 300);
        gridBox.getChildren().add(vectorGridCanvas);
        tabGrid.setContent(gridBox);
        tabGrid.setClosable(false);

        // Tab C: Histogram
        Tab tabHist = new Tab("Histogram");
        CategoryAxis xAxis = new CategoryAxis();
        NumberAxis yAxis = new NumberAxis();
        histogramChart = new BarChart<>(xAxis, yAxis);
        histogramChart.setAnimated(false); // Disable animation for performance
        histogramChart.setLegendVisible(false);
        tabHist.setContent(histogramChart);
        tabHist.setClosable(false);

        visualizerPane.getTabs().addAll(tabInfo, tabGrid, tabHist);

        // Main Split
        SplitPane split = new SplitPane();
        split.getItems().addAll(leftPanel, resultsTable, visualizerPane);
        split.setDividerPositions(0.25, 0.65);

        root.setTop(topBar);
        root.setCenter(split);

        // --- Event Handlers ---

        btnSelect.setOnAction(e -> {
            DirectoryChooser dc = new DirectoryChooser();
            File f = dc.showDialog(primaryStage);
            if (f != null) {
                log("Selected: " + f.getAbsolutePath());
                btnStart.setUserData(f); // Store file in button data
            }
        });

        btnStart.setOnAction(e -> {
            File dir = (File) btnStart.getUserData();
            if (dir == null || !dir.exists()) {
                log("Error: No valid directory selected.");
                return;
            }
            isScanning = true;
            btnStart.setDisable(true);
            btnStop.setDisable(false);
            startProcessing(dir);
        });

        btnStop.setOnAction(e -> {
            isScanning = false;
            log("Stopping scan...");
            btnStart.setDisable(false);
            btnStop.setDisable(true);
        });

        // Selection Listener for Visualization
        resultsTable.getSelectionModel().selectedItemProperty().addListener((obs, oldVal, newVal) -> {
            if (newVal != null) {
                updateVisualizers(newVal);
            }
        });

        Scene scene = new Scene(root, 1200, 700);
        primaryStage.setTitle("Duplicate Photo Detector - Engineering Pass 1");
        primaryStage.setScene(scene);
        primaryStage.show();

        // Start the Consumer Thread (Processor)
        startConsumerThread();
    }

    @Override
    public void stop() throws Exception {
        executor.shutdownNow();
        isScanning = false;
        super.stop();
    }

    // --- Core Logic ---

    private void log(String msg) {
        Platform.runLater(() -> logArea.appendText(msg + "\n"));
    }

    private void startProcessing(File rootDir) {
        filesFound.set(0);
        filesProcessed.set(0);
        resultsTable.getItems().clear();

        // Producer Thread (Crawler)
        Thread crawler = new Thread(() -> {
            try {
                Files.walkFileTree(rootDir.toPath(), new SimpleFileVisitor<Path>() {
                    @Override
                    public FileVisitResult visitFile(Path file, BasicFileAttributes attrs) {
                        if (!isScanning) return FileVisitResult.TERMINATE;

                        String name = file.toString().toLowerCase();
                        if (name.endsWith(".jpg") || name.endsWith(".jpeg") || name.endsWith(".png")) {
                            filesFound.incrementAndGet();
                            try {
                                processingQueue.put(file);
                            } catch (InterruptedException e) {
                                Thread.currentThread().interrupt();
                                return FileVisitResult.TERMINATE;
                            }
                            Platform.runLater(() -> updateProgress());
                        }
                        return FileVisitResult.CONTINUE;
                    }
                });
            } catch (IOException e) {
                log("Crawler Error: " + e.getMessage());
            }
            log("Crawling complete. Waiting for processor...");
        });
        crawler.setDaemon(true);
        crawler.start();
    }

    private void startConsumerThread() {
        Thread consumer = new Thread(() -> {
            while (true) {
                try {
                    Path p = processingQueue.take();
                    // Offload actual heavy processing to Executor to use all cores
                    executor.submit(() -> processImage(p));
                } catch (InterruptedException e) {
                    break;
                }
            }
        });
        consumer.setDaemon(true);
        consumer.start();
    }

    private void processImage(Path path) {
        try {
            File file = path.toFile();
            long size = file.length();
            long lastMod = file.lastModified();

            // 1. Sync Check (Re-entrancy)
            ImageRecord existing = dbManager.getRecord(path.toString());
            if (existing != null && existing.lastMod == lastMod && existing.size == size) {
                // File unchanged, skip heavy processing
                Platform.runLater(() -> {
                    existing.status = "SYNCED (Skipped)";
                    log("Skipped (Up-to-date): " + file.getName());
                    resultsTable.getItems().add(existing);
                    filesProcessed.incrementAndGet();
                    updateProgress();
                });
                return;
            }

            // 2. Heavy Processing
            String hash = calculateHash(file);
            VectorData vectors = generateVectors(file); // 8x8 grid and Histogram

            ImageRecord rec = new ImageRecord();
            rec.path = path.toString();
            rec.size = size;
            rec.lastMod = lastMod;
            rec.hash = hash;
            rec.status = (existing == null) ? "NEW" : "UPDATED";
            rec.gridData = vectors.grid;
            rec.histogram = vectors.histogram;

            // 3. Persist
            dbManager.upsert(rec);

            // 4. UI Update
            Platform.runLater(() -> {
                resultsTable.getItems().add(rec);
                log("Processed: " + file.getName());
                filesProcessed.incrementAndGet();
                updateProgress();
            });

        } catch (Exception e) {
            log("Error processing " + path.getFileName() + ": " + e.getMessage());
        }
    }

    private void updateProgress() {
        int found = filesFound.get();
        int processed = filesProcessed.get();
        statusLabel.setText(String.format("Found: %d | Processed: %d", found, processed));
        if (found > 0) {
            queueProgress.setProgress((double) processed / found);
        }
    }

    private void updateVisualizers(ImageRecord rec) {
        // Update Info Tab
        StringBuilder info = new StringBuilder();
        info.append("Path: ").append(rec.path).append("\n");
        info.append("Size: ").append(rec.size).append(" bytes\n");
        info.append("Hash: ").append(rec.hash).append("\n");
        info.append("Status: ").append(rec.status).append("\n");
        infoTabArea.setText(info.toString());

        // Update 8x8 Grid Canvas
        if (rec.gridData != null) {
            GraphicsContext gc = vectorGridCanvas.getGraphicsContext2D();
            gc.clearRect(0, 0, vectorGridCanvas.getWidth(), vectorGridCanvas.getHeight());
            double cellW = vectorGridCanvas.getWidth() / 8.0;
            double cellH = vectorGridCanvas.getHeight() / 8.0;

            int idx = 0;
            for (int y = 0; y < 8; y++) {
                for (int x = 0; x < 8; x++) {
                    if (idx + 2 < rec.gridData.length) {
                        int r = rec.gridData[idx] & 0xFF;
                        int g = rec.gridData[idx+1] & 0xFF;
                        int b = rec.gridData[idx+2] & 0xFF;
                        gc.setFill(Color.rgb(r, g, b));
                        gc.fillRect(x * cellW, y * cellH, cellW, cellH);
                        idx += 3;
                    }
                }
            }
        }

        // Update Histogram
        histogramChart.getData().clear();
        if (rec.histogram != null) {
            XYChart.Series<String, Number> series = new XYChart.Series<>();
            for (int i = 0; i < rec.histogram.length; i++) {
                // Only show non-zero bars for cleanliness
                if (rec.histogram[i] > 0.01) {
                    series.getData().add(new XYChart.Data<>(String.valueOf(i), rec.histogram[i]));
                }
            }
            histogramChart.getData().add(series);
        }
    }

    // --- Helper Methods (Algorithms) ---

    private String calculateHash(File file) throws Exception {
        // NOTE: In production, replace with xxHash/CRC32C for speed.
        // Using SHA-256 here for standard library compatibility.
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        try (FileInputStream fis = new FileInputStream(file)) {
            byte[] byteArray = new byte[1024];
            int bytesCount = 0;
            while ((bytesCount = fis.read(byteArray)) != -1) {
                digest.update(byteArray, 0, bytesCount);
            }
        }
        byte[] bytes = digest.digest();
        StringBuilder sb = new StringBuilder();
        for (byte b : bytes) sb.append(String.format("%02x", b));
        return sb.toString();
    }

    private VectorData generateVectors(File file) throws IOException {
        BufferedImage img = ImageIO.read(file);
        if (img == null) return new VectorData(new byte[192], new float[64]);

        // 1. Generate 8x8 Grid (192 bytes)
        // Resize to 8x8
        BufferedImage scaled = new BufferedImage(8, 8, BufferedImage.TYPE_INT_RGB);
        java.awt.Graphics2D g2d = scaled.createGraphics();
        g2d.drawImage(img, 0, 0, 8, 8, null);
        g2d.dispose();

        byte[] grid = new byte[192];
        int idx = 0;
        for (int y=0; y<8; y++) {
            for (int x=0; x<8; x++) {
                int rgb = scaled.getRGB(x, y);
                grid[idx++] = (byte)((rgb >> 16) & 0xFF); // R
                grid[idx++] = (byte)((rgb >> 8) & 0xFF);  // G
                grid[idx++] = (byte)(rgb & 0xFF);         // B
            }
        }

        // 2. Generate 64-bin Posterized Histogram
        // Resize to something manageable for speed (e.g., 128x128) for stats
        BufferedImage analysisImg = new BufferedImage(128, 128, BufferedImage.TYPE_INT_RGB);
        g2d = analysisImg.createGraphics();
        g2d.drawImage(img, 0, 0, 128, 128, null);
        g2d.dispose();

        float[] hist = new float[64];
        int totalPixels = 128 * 128;

        for (int y=0; y<128; y++) {
            for (int x=0; x<128; x++) {
                int rgb = analysisImg.getRGB(x, y);
                int r = (rgb >> 16) & 0xFF;
                int g = (rgb >> 8) & 0xFF;
                int b = rgb & 0xFF;

                // Posterize: Take top 2 bits of each channel (Values 0-3)
                int r2 = r >> 6;
                int g2 = g >> 6;
                int b2 = b >> 6;

                // Index = R(2bits) | G(2bits) | B(2bits) => 0..63
                int bin = (r2 << 4) | (g2 << 2) | b2;
                hist[bin]++;
            }
        }
        // Normalize
        for(int i=0; i<64; i++) hist[i] /= totalPixels;

        return new VectorData(grid, hist);
    }

    // --- Data Classes ---

    static class VectorData {
        byte[] grid;
        float[] histogram;
        public VectorData(byte[] grid, float[] histogram) {
            this.grid = grid;
            this.histogram = histogram;
        }
    }

    public static class ImageRecord {
        public String path;
        public long size;
        public long lastMod;
        public String hash;
        public String status;
        public byte[] gridData;
        public float[] histogram;
    }

    // --- Database Manager (Inner Class) ---

    class DatabaseManager {
        private Connection conn;

        public void init() {
            try {
                conn = DriverManager.getConnection(DB_URL);
                Statement stmt = conn.createStatement();
                String sql = "CREATE TABLE IF NOT EXISTS IMAGES (" +
                        "path VARCHAR(1024) PRIMARY KEY, " +
                        "file_size BIGINT, " +
                        "last_modified BIGINT, " +
                        "file_hash VARCHAR(64), " +
                        "grid_data BINARY(192), " +
                        "histogram ARRAY)";
                stmt.execute(sql);
                // Index for the Fast Pass
                stmt.execute("CREATE INDEX IF NOT EXISTS idx_hash_size ON IMAGES(file_hash, file_size)");
            } catch (SQLException e) {
                e.printStackTrace();
            }
        }

        public ImageRecord getRecord(String path) {
            try {
                PreparedStatement ps = conn.prepareStatement("SELECT * FROM IMAGES WHERE path = ?");
                ps.setString(1, path);
                ResultSet rs = ps.executeQuery();
                if (rs.next()) {
                    ImageRecord rec = new ImageRecord();
                    rec.path = rs.getString("path");
                    rec.size = rs.getLong("file_size");
                    rec.lastMod = rs.getLong("last_modified");
                    rec.hash = rs.getString("file_hash");
                    rec.gridData = rs.getBytes("grid_data");
                    // H2 Array to Java Float Array
                    Object[] arr = (Object[]) rs.getArray("histogram").getArray();
                    rec.histogram = new float[arr.length];
                    for(int i=0; i<arr.length; i++) rec.histogram[i] = ((Number)arr[i]).floatValue();

                    return rec;
                }
            } catch (SQLException e) {
                e.printStackTrace();
            }
            return null;
        }

        public void upsert(ImageRecord rec) {
            try {
                // Using MERGE (H2 specific upsert)
                String sql = "MERGE INTO IMAGES KEY(path) VALUES (?, ?, ?, ?, ?, ?)";
                PreparedStatement ps = conn.prepareStatement(sql);
                ps.setString(1, rec.path);
                ps.setLong(2, rec.size);
                ps.setLong(3, rec.lastMod);
                ps.setString(4, rec.hash);
                ps.setBytes(5, rec.gridData);

                // Convert float[] to Object[] for JDBC
                Object[] histObj = new Object[rec.histogram.length];
                for(int i=0; i<rec.histogram.length; i++) histObj[i] = rec.histogram[i];
                ps.setObject(6, histObj);

                ps.execute();
            } catch (SQLException e) {
                e.printStackTrace();
            }
        }
    }
}