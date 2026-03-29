// invoice-analyzer.service.ts
import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError } from 'rxjs/operators';

@Injectable({
    providedIn: 'root'
})
export class InvoiceAnalyzerService {

    private API = 'http://localhost:9000/analyze-invoice';

    constructor(private http: HttpClient) { }

    analyze(data: any) {
        return this.http.post(this.API, data);
    }

}