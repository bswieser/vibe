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
import java.io.FileWriter;
import java.io.PrintWriter;
import java.io.ObjectInputStream;
import java.io.ObjectOutputStream;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.Serializable;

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
    private static final String STATE_FILE = "graph_state.ser";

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

        // Phase 0: Load existing graph state
        loadGraphState();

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
        
        // Phase 6: Save state and dump graph
        saveGraphState();
        exportGraphToJson("semantic_graph.json");
    }

    /**
     * Processes a single file: fingerprinting, snippet extraction, and semantic tagging.
     */
    private static void processFile(Path file, BasicFileAttributes attrs) {
        try {
            String pathStr = file.toAbsolutePath().toString();
            
            // Skip if already processed in a previous run
            if (fileNodes.containsKey(pathStr)) {
                return;
            }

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
                    
                    if (tags.isEmpty()) {
                        System.out.println("  [Warning] No topics extracted for: " + node.fileName);
                    }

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
                // Robust manual extraction without external JSON library
                int start = responseBody.indexOf("\"response\":\"");
                int end = responseBody.indexOf("\",\"done\"");
                
                if (start != -1 && end != -1 && start < end) {
                    String rawTags = responseBody.substring(start + 12, end)
                            .replace("\\n", " ")
                            .replace("\\\"", "\"")
                            .trim();
                            
                    // Strip out conversational filler some LLMs add
                    rawTags = rawTags.replaceFirst("(?i)^(here are the tags:|the tags are:|tags:)\\s*", "");
                    
                    List<String> parsedTags = Arrays.asList(rawTags.split("\\s*,\\s*"));
                    return parsedTags.stream().filter(t -> !t.isBlank()).toList();
                } else {
                    System.err.println("  [Error] Failed to parse Ollama response format.");
                }
            } else {
                System.err.println("  [Error] Ollama returned status code: " + response.statusCode());
            }
        } catch (Exception e) {
            System.err.println("  [Error] Ollama API call failed. Is it running? " + e.getMessage());
        }
        return new ArrayList<>();
    }

    /**
     * Dumps the entire in-memory graph to a JSON file format standard for graph visualizers.
     */
    private static void exportGraphToJson(String filename) {
        System.out.println("\nExporting graph to " + filename + "...");
        try (PrintWriter out = new PrintWriter(new FileWriter(filename))) {
            out.println("{");
            out.println("  \"nodes\": [");
            boolean firstNode = true;
            
            // Add File Nodes
            for (FileNode fn : fileNodes.values()) {
                if (!firstNode) out.println(",");
                out.printf("    {\"id\": \"%s\", \"group\": \"file\", \"name\": \"%s\", \"size\": %d}", 
                        escapeJson(fn.path), escapeJson(fn.fileName), fn.sizeBytes);
                firstNode = false;
            }
            
            // Add Topic Nodes
            for (String topic : topicToFiles.keySet()) {
                if (!firstNode) out.println(",");
                out.printf("    {\"id\": \"topic_%s\", \"group\": \"topic\", \"name\": \"%s\"}", 
                        escapeJson(topic), escapeJson(topic));
                firstNode = false;
            }

            // Add Hash Nodes (for duplicate tracking)
            for (String hash : hashToFiles.keySet()) {
                if (!firstNode) out.println(",");
                out.printf("    {\"id\": \"hash_%s\", \"group\": \"hash\", \"name\": \"Hash: %s\"}", 
                        escapeJson(hash), escapeJson(hash.substring(0, 8) + "..."));
                firstNode = false;
            }

            out.println();
            out.println("  ],");
            out.println("  \"links\": [");
            
            boolean firstLink = true;
            
            // Add Edges (Links)
            for (FileNode fn : fileNodes.values()) {
                // Link: File -> Topic
                for (String tag : fn.tags) {
                    if (!firstLink) out.println(",");
                    out.printf("    {\"source\": \"%s\", \"target\": \"topic_%s\", \"label\": \"HAS_TOPIC\"}", 
                            escapeJson(fn.path), escapeJson(tag.toLowerCase()));
                    firstLink = false;
                }
                
                // Link: File -> Hash
                if (!firstLink) out.println(",");
                out.printf("    {\"source\": \"%s\", \"target\": \"hash_%s\", \"label\": \"HAS_HASH\"}", 
                        escapeJson(fn.path), escapeJson(fn.sha256Hash));
                firstLink = false;
            }
            
            out.println();
            out.println("  ]");
            out.println("}");
            System.out.println("Export complete. You can now load '" + filename + "' into a Graph Visualizer.");
        } catch (Exception e) {
            System.err.println("Failed to export graph: " + e.getMessage());
        }
    }

    private static String escapeJson(String s) {
        if (s == null) return "";
        return s.replace("\\", "\\\\").replace("\"", "\\\"");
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

    // --- State Persistence ---

    @SuppressWarnings("unchecked")
    private static void loadGraphState() {
        Path statePath = Paths.get(STATE_FILE);
        if (!Files.exists(statePath)) {
            System.out.println("No existing state found. Starting fresh.");
            return;
        }
        
        System.out.println("Loading existing graph state from " + STATE_FILE + "...");
        try (ObjectInputStream ois = new ObjectInputStream(new FileInputStream(STATE_FILE))) {
            ConcurrentHashMap<String, FileNode> loadedNodes = (ConcurrentHashMap<String, FileNode>) ois.readObject();
            fileNodes.putAll(loadedNodes);
            
            // Rebuild indices
            for (FileNode node : fileNodes.values()) {
                hashToFiles.computeIfAbsent(node.sha256Hash, k -> ConcurrentHashMap.newKeySet()).add(node.path);
                for (String tag : node.tags) {
                    topicToFiles.computeIfAbsent(tag.toLowerCase(), k -> ConcurrentHashMap.newKeySet()).add(node.path);
                }
            }
            System.out.println("Loaded " + fileNodes.size() + " files from previous runs.");
        } catch (Exception e) {
            System.err.println("Failed to load state. Starting fresh. Error: " + e.getMessage());
        }
    }

    private static void saveGraphState() {
        System.out.println("Saving graph state to " + STATE_FILE + "...");
        try (ObjectOutputStream oos = new ObjectOutputStream(new FileOutputStream(STATE_FILE))) {
            oos.writeObject(fileNodes);
        } catch (Exception e) {
            System.err.println("Failed to save state: " + e.getMessage());
        }
    }

    // --- Graph Data Structures ---

    static class FileNode implements Serializable {
        private static final long serialVersionUID = 1L;
        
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