import { TestBed } from '@angular/core/testing';

import { DashboardScriptLoaderService } from './dashboard-script-loader';

describe('DashboardScriptLoaderService', () => {
  let service: DashboardScriptLoaderService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(DashboardScriptLoaderService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
