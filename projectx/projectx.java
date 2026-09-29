import java.io.IOException;
import java.nio.file.*;
import java.nio.file.attribute.BasicFileAttributes;
import java.security.MessageDigest;
import java.util.*;
import java.util.concurrent.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Instant;
import java.time.ZoneId;

/**
 * Semantic Graph Builder
 * Requirements: Java 21+ (utilizes Virtual Threads)
 * Ensure Ollama is running locally on port 11434 with a model installed (e.g., 'llama3').
 * * To run: java SemanticGraphBuilder.java <path_to_scan>
 */
public class SemanticGraphBuilder {

    // Configuration
    private static final String OLLAMA_URL = "http://localhost:11434/api/generate";
    private static final String OLLAMA_MODEL = "gemma2:2b"; // Change to your preferred local model
    private static final int MAX_SNIPPET_LENGTH = 1000;

    // Graph Storage (In-Memory)
    private static final ConcurrentHashMap<String, FileNode> fileNodes = new ConcurrentHashMap<>();
    private static final ConcurrentHashMap<String, Set<String>> topicToFiles = new ConcurrentHashMap<>();
    private static final ConcurrentHashMap<String, Set<String>> hashToFiles = new ConcurrentHashMap<>();
    
    // Virtual Thread Executor for high-concurrency I/O
    private static final ExecutorService executor = Executors.newVirtualThreadPerTaskExecutor();
    private static final HttpClient httpClient = HttpClient.newHttpClient();

    public static void main(String[] args) throws Exception {
        if (args.length == 0) {
            System.out.println("Usage: java SemanticGraphBuilder <directory_path>");
            return;
        }

        Path startPath = Paths.get(args[0]);
        if (!Files.exists(startPath) || !Files.isDirectory(startPath)) {
            System.out.println("Invalid directory path.");
            return;
        }

        System.out.println("Starting high-concurrency scan of: " + startPath);
        long startTime = System.currentTimeMillis();

        // Phase 1 & 2: Crawl directory and submit tasks to Virtual Threads
        Files.walkFileTree(startPath, new SimpleFileVisitor<>() {
            @Override
            public FileVisitResult visitFile(Path file, BasicFileAttributes attrs) {
                if (attrs.isRegularFile() && !file.toFile().isHidden()) {
                    executor.submit(() -> processFile(file, attrs));
                }
                return FileVisitResult.CONTINUE;
            }
        });

        // Wait for all tasks to complete
        executor.shutdown();
        executor.awaitTermination(1, TimeUnit.HOURS);

        long duration = System.currentTimeMillis() - startTime;
        System.out.println("Scan complete in " + duration + "ms.");
        
        // Phase 5: Output Graph Statistics & Answer Queries
        printGraphStatistics();
        simulateQueries();
    }

    /**
     * Processes a single file: fingerprinting, snippet extraction, and semantic tagging.
     */
    private static void processFile(Path file, BasicFileAttributes attrs) {
        try {
            String pathStr = file.toAbsolutePath().toString();
            String extension = getFileExtension(pathStr);
            long size = attrs.size();
            long timestamp = attrs.creationTime().toMillis();
            String year = Instant.ofEpochMilli(timestamp).atZone(ZoneId.systemDefault()).getYear() + "";

            // Calculate Fingerprint (Hash) to detect exact duplicates
            String hash = calculateSHA256(file);
            
            // Build initial Node
            FileNode node = new FileNode(pathStr, file.getFileName().toString(), extension, size, year, hash);

            // Extract text snippet if it's a readable text file
            if (isTextFile(extension)) {
                String snippet = extractSnippet(file);
                if (!snippet.isEmpty()) {
                    // Call Ollama for Semantic Meaning
                    List<String> tags = getSemanticTagsFromOllama(snippet);
                    node.setTags(tags);
                    
                    // Add edges to Topic Nodes
                    for (String tag : tags) {
                        topicToFiles.computeIfAbsent(tag.toLowerCase(), k -> ConcurrentHashMap.newKeySet()).add(pathStr);
                    }
                }
            }

            // Store File Node
            fileNodes.put(pathStr, node);

            // Add edge to Hash Node (Duplicate tracking)
            hashToFiles.computeIfAbsent(hash, k -> ConcurrentHashMap.newKeySet()).add(pathStr);

            System.out.println("Processed: " + node.fileName + " | Tags: " + node.tags);

        } catch (Exception e) {
            System.err.println("Failed to process file: " + file + " - " + e.getMessage());
        }
    }

    /**
     * Calls local Ollama API to extract conceptual semantic tags.
     */
    private static List<String> getSemanticTagsFromOllama(String snippet) {
        try {
            // Clean snippet to prevent JSON breakage
            String cleanSnippet = snippet.replace("\"", "\\\"").replace("\n", " ").replace("\r", "");
            
            String prompt = "You are a semantic analyzer. Read this file snippet and reply with EXACTLY three distinct, single-word conceptual categories or topics separated by commas. No other text. Snippet: " + cleanSnippet;
            
            String jsonPayload = """
                {
                    "model": "%s",
                    "prompt": "%s",
                    "stream": false
                }
                """.formatted(OLLAMA_MODEL, prompt);

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(OLLAMA_URL))
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(jsonPayload))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            
            if (response.statusCode() == 200) {
                String responseBody = response.body();
                // Extremely basic JSON extraction for "response":"..."
                Pattern pattern = Pattern.compile("\"response\":\"(.*?)\"");
                Matcher matcher = pattern.matcher(responseBody);
                if (matcher.find()) {
                    String rawTags = matcher.group(1).replace("\\n", "").trim();
                    return Arrays.asList(rawTags.split("\\s*,\\s*"));
                }
            }
        } catch (Exception e) {
            System.err.println("Ollama API call failed. Is it running? " + e.getMessage());
        }
        return new ArrayList<>();
    }

    /**
     * Simulates answering spatial/graph queries based on the generated semantic graph.
     */
    private static void simulateQueries() {
        System.out.println("\n--- Graph Queries ---");
        
        // Query 1: Show me all my duplicates
        System.out.println("\nQuery: Show me all exact duplicates:");
        boolean foundDups = false;
        for (Map.Entry<String, Set<String>> entry : hashToFiles.entrySet()) {
            if (entry.getValue().size() > 1) {
                foundDups = true;
                System.out.println("Hash " + entry.getKey() + " has " + entry.getValue().size() + " copies:");
                for (String path : entry.getValue()) {
                    System.out.println("  -> " + path);
                }
            }
        }
        if (!foundDups) System.out.println("No duplicates found!");

        // Query 2: Show me documents grouped by topic
        System.out.println("\nQuery: Semantic Clusters (Topics):");
        topicToFiles.entrySet().stream()
            .sorted((e1, e2) -> Integer.compare(e2.getValue().size(), e1.getValue().size()))
            .limit(5) // Show top 5 topics
            .forEach(entry -> {
                System.out.println("Topic [" + entry.getKey() + "] contains " + entry.getValue().size() + " files.");
            });
            
        // Query 3: Show me documents by Year
        System.out.println("\nQuery: Temporal Context (Files by Year):");
        Map<String, Integer> yearCounts = new HashMap<>();
        for (FileNode node : fileNodes.values()) {
            yearCounts.put(node.yearCreated, yearCounts.getOrDefault(node.yearCreated, 0) + 1);
        }
        yearCounts.forEach((year, count) -> System.out.println("Year " + year + ": " + count + " files"));
    }

    private static void printGraphStatistics() {
        System.out.println("\n--- Graph Statistics ---");
        System.out.println("Total File Nodes: " + fileNodes.size());
        System.out.println("Total Semantic Topics Discovered: " + topicToFiles.size());
        System.out.println("Total Unique Hashes: " + hashToFiles.size());
    }

    // --- Helper Methods ---

    private static String calculateSHA256(Path file) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        byte[] hashBytes = digest.digest(Files.readAllBytes(file));
        StringBuilder hexString = new StringBuilder();
        for (byte b : hashBytes) {
            String hex = Integer.toHexString(0xff & b);
            if (hex.length() == 1) hexString.append('0');
            hexString.append(hex);
        }
        return hexString.toString();
    }

    private static String extractSnippet(Path file) throws IOException {
        try {
            String content = Files.readString(file);
            return content.substring(0, Math.min(content.length(), MAX_SNIPPET_LENGTH));
        } catch (Exception e) {
            // Might not be standard UTF-8 text
            return "";
        }
    }

    private static boolean isTextFile(String extension) {
        Set<String> textExts = Set.of("txt", "md", "csv", "json", "xml", "java", "py", "html", "js", "css");
        return textExts.contains(extension.toLowerCase());
    }

    private static String getFileExtension(String fileName) {
        int dotIndex = fileName.lastIndexOf('.');
        return (dotIndex == -1) ? "" : fileName.substring(dotIndex + 1);
    }

    // --- Graph Data Structures ---

    static class FileNode {
        String path;
        String fileName;
        String type;
        long sizeBytes;
        String yearCreated;
        String sha256Hash;
        List<String> tags = new ArrayList<>();

        public FileNode(String path, String fileName, String type, long sizeBytes, String yearCreated, String sha256Hash) {
            this.path = path;
            this.fileName = fileName;
            this.type = type;
            this.sizeBytes = sizeBytes;
            this.yearCreated = yearCreated;
            this.sha256Hash = sha256Hash;
        }

        public void setTags(List<String> tags) {
            this.tags = tags;
        }
    }
}