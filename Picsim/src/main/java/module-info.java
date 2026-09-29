module com.example.picsim {
    requires javafx.controls;
    requires javafx.fxml;
    requires java.desktop;
    requires java.sql;


    opens com.example.picsim to javafx.fxml;
    exports com.example.picsim;
}